//! Phase S — Event surface + automation engine.
//!
//! Every event published on the shared `EventBus` is fanned out to registered
//! `EventHandler`s. This module provides two:
//!
//! 1. **WebhookDispatch** — forwards matching events to configured outbound
//!    webhook URLs (the "outbound webhooks" surface).
//! 2. **AutomationEngine** — evaluates persisted `automation_rules`
//!    (trigger event → ordered actions) and runs them: emit a chained event,
//!    call a webhook, insert a DB row (into a Model table), or dispatch a
//!    capability request to a module.
//!
//! Both also append to a ring `event_log` so events are inspectable/replayable.
//! All state is persisted to SQLite so rules survive restart.

use crate::db::DbPool;
use crate::error::AppError;
use crate::network::NetworkService;
use master_modules::module::{EventBus, EventHandler, ModuleRequest, ModuleTransport};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

// ── Persisted shapes ───────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookEndpoint {
    pub id: String,
    pub event: String,
    pub url: String,
    pub secret: Option<String>,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AutomationAction {
    /// Publish another event (event chaining / workflows).
    Emit {
        name: String,
        payload: serde_json::Value,
    },
    /// Call an arbitrary webhook URL.
    Webhook { url: String, secret: Option<String> },
    /// Insert a row into a (Model) table.
    DbInsert {
        table: String,
        values: std::collections::HashMap<String, serde_json::Value>,
    },
    /// Dispatch a capability request to a module (e.g. send mail, start job).
    ModuleRequest { req: ModuleRequest },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutomationRule {
    pub id: String,
    pub name: String,
    pub trigger_event: String,
    pub active: bool,
    pub actions: Vec<AutomationAction>,
}

// ── Engine ────────────────────────────────────────────────────────────────

pub struct AutomationEngine {
    pool: DbPool,
    network: Arc<NetworkService>,
    bus: EventBus,
    host: Arc<dyn ModuleTransport>,
}

impl AutomationEngine {
    pub fn new(
        pool: DbPool,
        network: Arc<NetworkService>,
        bus: EventBus,
        host: Arc<dyn ModuleTransport>,
    ) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(
                "CREATE TABLE IF NOT EXISTS webhook_endpoints (
                    id TEXT PRIMARY KEY, event TEXT NOT NULL, url TEXT NOT NULL,
                    secret TEXT, active INTEGER NOT NULL DEFAULT 1);
                 CREATE TABLE IF NOT EXISTS automation_rules (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, trigger_event TEXT NOT NULL,
                    active INTEGER NOT NULL DEFAULT 1, actions TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS event_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
                    payload TEXT NOT NULL, at TEXT NOT NULL);",
            );
        }
        Self {
            pool,
            network,
            bus,
            host,
        }
    }

    // ── persistence helpers ──

    pub fn save_webhook(&self, w: &WebhookEndpoint) -> Result<(), AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute(
            "INSERT INTO webhook_endpoints (id, event, url, secret, active)
             VALUES (?1,?2,?3,?4,?5)
             ON CONFLICT(id) DO UPDATE SET event=?2, url=?3, secret=?4, active=?5",
            rusqlite::params![w.id, w.event, w.url, w.secret, w.active as i64],
        )
        .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }

    pub fn list_webhooks(&self) -> Result<Vec<WebhookEndpoint>, AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT id, event, url, secret, active FROM webhook_endpoints ORDER BY event")
            .map_err(|e| AppError::Database(e.to_string()))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(WebhookEndpoint {
                    id: r.get(0)?,
                    event: r.get(1)?,
                    url: r.get(2)?,
                    secret: r.get(3)?,
                    active: r.get::<_, i64>(4)? != 0,
                })
            })
            .map_err(|e| AppError::Database(e.to_string()))?;
        rows.map(|r| r.map_err(|e| AppError::Database(e.to_string())))
            .collect()
    }

    pub fn delete_webhook(&self, id: &str) -> Result<(), AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute("DELETE FROM webhook_endpoints WHERE id=?1", [id])
            .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }

    pub fn save_rule(&self, rule: &AutomationRule) -> Result<(), AppError> {
        let json =
            serde_json::to_string(&rule.actions).map_err(|e| AppError::Internal(e.to_string()))?;
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute(
            "INSERT INTO automation_rules (id, name, trigger_event, active, actions)
             VALUES (?1,?2,?3,?4,?5)
             ON CONFLICT(id) DO UPDATE SET name=?2, trigger_event=?3, active=?4, actions=?5",
            rusqlite::params![
                rule.id,
                rule.name,
                rule.trigger_event,
                rule.active as i64,
                json
            ],
        )
        .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }

    pub fn list_rules(&self) -> Result<Vec<AutomationRule>, AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT id, name, trigger_event, active, actions FROM automation_rules ORDER BY name")
            .map_err(|e| AppError::Database(e.to_string()))?;
        let rows = stmt
            .query_map([], |r| {
                let actions: String = r.get(4)?;
                let actions: Vec<AutomationAction> =
                    serde_json::from_str(&actions).map_err(|_| {
                        rusqlite::Error::InvalidColumnType(
                            4,
                            "actions".into(),
                            rusqlite::types::Type::Text,
                        )
                    })?;
                Ok(AutomationRule {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    trigger_event: r.get(2)?,
                    active: r.get::<_, i64>(3)? != 0,
                    actions,
                })
            })
            .map_err(|e| AppError::Database(e.to_string()))?;
        rows.map(|r| r.map_err(|e| AppError::Database(e.to_string())))
            .collect()
    }

    pub fn delete_rule(&self, id: &str) -> Result<(), AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute("DELETE FROM automation_rules WHERE id=?1", [id])
            .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }

    pub fn recent_events(
        &self,
        limit: u32,
    ) -> Result<Vec<(String, serde_json::Value, String)>, AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT name, payload, at FROM event_log ORDER BY id DESC LIMIT ?1")
            .map_err(|e| AppError::Database(e.to_string()))?;
        let rows = stmt
            .query_map([limit], |r| {
                let payload: String = r.get(1)?;
                Ok((
                    r.get::<_, String>(0)?,
                    serde_json::from_str::<serde_json::Value>(&payload)
                        .unwrap_or(serde_json::Value::Null),
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(|e| AppError::Database(e.to_string()))?;
        rows.map(|r| r.map_err(|e| AppError::Database(e.to_string())))
            .collect()
    }

    fn log_event(&self, name: &str, payload: &serde_json::Value) {
        if let Ok(conn) = self.pool.get() {
            let _ = conn.execute(
                "INSERT INTO event_log (name, payload, at) VALUES (?1,?2,?3)",
                rusqlite::params![name, payload.to_string(), chrono::Utc::now().to_rfc3339()],
            );
        }
    }

    /// Run one action. Network/async work is spawned off the (sync) handler
    /// thread via Tauri's async runtime so it never blocks the bus publisher.
    fn run_action(&self, action: &AutomationAction) {
        match action {
            AutomationAction::Emit { name, payload } => {
                self.bus.publish(name, payload.clone());
            }
            AutomationAction::Webhook { url, secret } => {
                let net = self.network.clone();
                let url = url.clone();
                let secret = secret.clone();
                let payload = serde_json::json!({ "fired_by": "automation" });
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = net.http_post(&url, &payload, secret.as_deref()).await {
                        tracing::warn!("automation webhook failed ({url}): {e}");
                    }
                });
            }
            AutomationAction::DbInsert { table, values } => {
                if let Ok(conn) = self.pool.get() {
                    if let Err(e) = crate::db::dynamic::insert_row(&conn, table, values) {
                        tracing::warn!("automation db_insert failed ({table}): {e}");
                    }
                }
            }
            AutomationAction::ModuleRequest { req } => {
                if let Err(e) = self.host.dispatch(req.clone()) {
                    tracing::warn!("automation module_request failed: {e}");
                }
            }
        }
    }
}

impl EventHandler for AutomationEngine {
    fn handle(&self, name: &str, payload: &serde_json::Value) {
        self.log_event(name, payload);

        // 1) webhook dispatch for matching active endpoints.
        if let Ok(endpoints) = self.list_webhooks() {
            for ep in endpoints
                .into_iter()
                .filter(|e| e.active && e.event == name)
            {
                let net = self.network.clone();
                let url = ep.url.clone();
                let secret = ep.secret.clone();
                let body = payload.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = net.http_post(&url, &body, secret.as_deref()).await {
                        tracing::warn!("webhook dispatch failed ({url}): {e}");
                    }
                });
            }
        }

        // 2) automation rules for this trigger event.
        if let Ok(rules) = self.list_rules() {
            for rule in rules
                .into_iter()
                .filter(|r| r.active && r.trigger_event == name)
            {
                for action in &rule.actions {
                    self.run_action(action);
                }
            }
        }
    }
}
