//! Module registry: trait-based modules, capability bus, event bus, and a
//! persisted, guarded state machine.
//!
//! Phase L delivers the seam from `modularized.md` §3–§4: a module implements
//! the SDK `Module` trait; the host gives it a `ModuleContext` (capability bus)
//! and drives its lifecycle through the `next_state` machine. The same trait is
//! used for embedded (in-process) and sidecar (separate binary) modules — only
//! the `ModuleTransport` differs (see `sidecar` module).

use crate::config::ConfigService;
use crate::db::DbPool;
use crate::error::AppError;
use crate::licensing::EntitlementEngine;
use master_modules::module::{
    info, next_state, EventBus, Module, ModuleContext, ModuleRequest, ModuleResponse,
    ModuleTransport, Transition,
};
use master_modules::module::{SidecarTransport};
use master_modules::{ModuleClassification, ModuleInfo, ModuleManifest, ModuleMode, ModuleStatus};
use rusqlite::OptionalExtension;
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;

const INIT_SQL: &str = "
CREATE TABLE IF NOT EXISTS module_status (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    error TEXT,
    updated_at TEXT NOT NULL
);";

/// Transport that turns a module's capability requests into host service calls.
/// This is the embedded (in-process) implementation; a sidecar would serialise
/// the `ModuleRequest` over stdio/socket instead.
pub struct HostTransport {
    pub db: DbPool,
    pub config: Arc<ConfigService>,
    pub licensing: Arc<EntitlementEngine>,
    pub bus: EventBus,
}

impl ModuleTransport for HostTransport {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        match req {
            ModuleRequest::DbQuery(q) => {
                let conn = self.db.get().map_err(|e| e.to_string())?;
                let res = crate::db::dynamic::query(&conn, &q).map_err(|e| e.to_string())?;
                Ok(ModuleResponse::Rows(res))
            }
            ModuleRequest::DbInsert { table, values } => {
                let conn = self.db.get().map_err(|e| e.to_string())?;
                let id = crate::db::dynamic::insert_row(&conn, &table, &values)
                    .map_err(|e| e.to_string())?;
                Ok(ModuleResponse::RowId(id))
            }
            ModuleRequest::ConfigGet { key } => {
                let cfg = self.config.load().map_err(|e| e.to_string())?;
                let v = cfg.feature_flags.get(&key).map(|b| serde_json::Value::Bool(*b));
                Ok(ModuleResponse::Value(v))
            }
            ModuleRequest::ConfigSet { key, value } => {
                let mut cfg = self.config.load().map_err(|e| e.to_string())?;
                cfg.feature_flags.insert(key, value_as_bool(&value));
                self.config.save(&cfg).map_err(|e| e.to_string())?;
                Ok(ModuleResponse::Ok)
            }
            ModuleRequest::Entitlement { feature } => {
                Ok(ModuleResponse::Allowed(self.licensing.check(&feature)))
            }
            ModuleRequest::Log { level, message } => {
                tracing::info!(target: "module", "{}: {}", level, message);
                Ok(ModuleResponse::Ok)
            }
            ModuleRequest::Emit { name, payload } => {
                self.bus.publish(&name, payload);
                Ok(ModuleResponse::Ok)
            }
        }
    }
}

fn value_as_bool(v: &serde_json::Value) -> bool {
    v.as_bool().unwrap_or_else(|| v.as_str() == Some("true"))
}

/// A registered module instance: manifest + the trait object + its context.
struct Entry {
    manifest: Arc<ModuleManifest>,
    module: Arc<dyn Module>,
    ctx: ModuleContext,
}

pub struct ModuleRegistry {
    entries: parking_lot::RwLock<HashMap<String, Entry>>,
    status: parking_lot::RwLock<HashMap<String, ModuleStatus>>,
    pool: DbPool,
    bus: EventBus,
    host: Arc<dyn ModuleTransport>,
}

impl ModuleRegistry {
    pub fn new(
        pool: DbPool,
        config: Arc<ConfigService>,
        licensing: Arc<EntitlementEngine>,
    ) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(INIT_SQL);
        }
        let bus = EventBus::new();
        let host: Arc<dyn ModuleTransport> = Arc::new(HostTransport {
            db: pool.clone(),
            config,
            licensing,
            bus: bus.clone(),
        });
        Self {
            entries: parking_lot::RwLock::new(HashMap::new()),
            status: parking_lot::RwLock::new(HashMap::new()),
            pool,
            bus,
            host,
        }
    }

    /// Scan manifests and register each as an embedded module.
    pub fn scan(&self, dir: &Path) {
        if !dir.exists() {
            return;
        }
        let mut entries = self.entries.write();
        let mut status = self.status.write();
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            let bytes = match std::fs::read(&path) {
                Ok(b) => b,
                Err(_) => continue,
            };
            match ModuleManifest::from_json(&bytes) {
                Ok(manifest) => {
                    let id = manifest.id.clone();
                    let always_active = manifest.always_active;
                    let arc = Arc::new(manifest);
                    // Pick the transport by mode. Sidecar modules run as a
                    // separate binary (JSON-lines protocol); if the binary is
                    // missing we fall back to the host transport rather than
                    // failing the whole scan.
                    let transport: Arc<dyn ModuleTransport> = match arc.mode {
                        ModuleMode::Embedded => self.host.clone(),
                        ModuleMode::Sidecar | ModuleMode::Standalone => {
                            let bin = format!("master-module-{}", id);
                            match SidecarTransport::spawn(&bin, &[]) {
                                Ok(t) => Arc::new(t),
                                Err(e) => {
                                    tracing::warn!(
                                        "sidecar {} unavailable ({}); using host transport",
                                        id,
                                        e
                                    );
                                    self.host.clone()
                                }
                            }
                        }
                    };
                    let ctx = ModuleContext::new(arc.clone(), self.bus.clone(), transport);
                    let module: Arc<dyn Module> = Arc::new(EmbeddedModule { id: id.clone() });
                    entries.insert(
                        id.clone(),
                        Entry { manifest: arc, module, ctx },
                    );
                    let persisted = self.load_status(&id);
                    let st = persisted.unwrap_or_else(|| {
                        if always_active {
                            ModuleStatus::Active
                        } else {
                            ModuleStatus::Registered
                        }
                    });
                    status.insert(id, st);
                }
                Err(e) => tracing::warn!("skip invalid manifest {:?}: {}", path, e),
            }
        }
        tracing::info!("scanned {} module manifests", entries.len());
    }

    fn load_status(&self, id: &str) -> Option<ModuleStatus> {
        let conn = self.pool.get().ok()?;
        let row: Option<String> = conn
            .query_row(
                "SELECT status FROM module_status WHERE id = ?1",
                [id],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .ok()
            .flatten();
        row.and_then(|s| parse_status(&s))
    }

    fn save_status(&self, id: &str, st: ModuleStatus, err: Option<&str>) {
        if let Ok(conn) = self.pool.get() {
            let _ = conn.execute(
                "INSERT INTO module_status (id, status, error, updated_at) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(id) DO UPDATE SET status = ?2, error = ?3, updated_at = ?4",
                rusqlite::params![
                    id,
                    status_str(st),
                    err,
                    chrono::Utc::now().to_rfc3339()
                ],
            );
        }
    }

    /// Apply a guarded transition; returns Err if the edge is illegal.
    fn transition(&self, id: &str, intent: Transition) -> Result<(), AppError> {
        if !self.entries.read().contains_key(id) {
            return Err(AppError::SubsystemNotFound(id.to_string()));
        }
        let cur = *self.status.read().get(id).unwrap_or(&ModuleStatus::Registered);
        let to = next_state(cur, intent).ok_or_else(|| {
            AppError::InvalidInput(format!("illegal transition {:?} -> {:?}", cur, intent))
        })?;
        self.status.write().insert(id.to_string(), to);
        self.save_status(id, to, None);
        Ok(())
    }

    pub fn list(&self) -> Vec<ModuleInfo> {
        let e = self.entries.read();
        let s = self.status.read();
        e.values()
            .map(|en| {
                let st = *s.get(&en.manifest.id).unwrap_or(&ModuleStatus::Registered);
                info(en.manifest.as_ref(), st)
            })
            .collect()
    }

    pub fn status(&self, id: &str) -> Option<ModuleStatus> {
        self.status.read().get(id).copied()
    }

    /// Start a module: drive the state machine and invoke the trait `start`.
    pub fn start(&self, id: &str) -> Result<(), AppError> {
        self.transition(id, Transition::Start)?;
        let ctrl: Option<(Arc<dyn Module>, ModuleContext)> = self
            .entries
            .read()
            .get(id)
            .map(|en| (en.module.clone(), en.ctx.clone()));
        if let Some((module, ctx)) = ctrl {
            if let Err(e) = module.start(&ctx) {
                self.transition(id, Transition::Fail).ok();
                self.save_status(id, ModuleStatus::Failed, Some(&e));
                return Err(AppError::Internal(format!("module {} start failed: {}", id, e)));
            }
        }
        self.transition(id, Transition::Succeed)
    }

    pub fn stop(&self, id: &str) -> Result<(), AppError> {
        self.transition(id, Transition::Stop)?;
        let ctrl: Option<(Arc<dyn Module>, ModuleContext)> = self
            .entries
            .read()
            .get(id)
            .map(|en| (en.module.clone(), en.ctx.clone()));
        if let Some((module, ctx)) = ctrl {
            let _ = module.stop(&ctx);
        }
        self.transition(id, Transition::Succeed)
    }

    pub fn restart(&self, id: &str) -> Result<(), AppError> {
        self.stop(id)?;
        self.start(id)
    }

    pub fn ensure_active(&self, id: &str) -> Result<(), AppError> {
        match self.status(id) {
            Some(ModuleStatus::Active) => Ok(()),
            Some(_) => self.start(id),
            None => Err(AppError::SubsystemNotFound(id.to_string())),
        }
    }

    /// Subscribe the caller to a module event (read side of the event bus).
    pub fn subscribe(&self, name: &str) -> master_modules::module::EventReceiver {
        self.bus.subscribe(name)
    }

    /// Shared event bus (used to attach the automation/webhook engine).
    pub fn bus(&self) -> EventBus {
        self.bus.clone()
    }

    /// Host capability transport (used by the automation engine to dispatch
    /// module requests as rule actions).
    pub fn host_transport(&self) -> Arc<dyn ModuleTransport> {
        self.host.clone()
    }

    pub fn classifications(&self) -> Vec<ModuleClassification> {
        let e = self.entries.read();
        e.values().map(|en| en.manifest.classification).collect()
    }
}

/// Placeholder embedded module. A real module (crm, signage, vault...) would
/// implement `Module` and register itself; this proves the trait + context +
/// capability-bus path end to end.
struct EmbeddedModule {
    id: String,
}

impl Module for EmbeddedModule {
    fn id(&self) -> &str {
        &self.id
    }
    fn start(&self, ctx: &ModuleContext) -> Result<(), String> {
        ctx.request(ModuleRequest::Log {
            level: "info".into(),
            message: format!("module {} started", self.id),
        })?;
        Ok(())
    }
    fn stop(&self, _ctx: &ModuleContext) -> Result<(), String> {
        Ok(())
    }
}

fn status_str(s: ModuleStatus) -> &'static str {
    match s {
        ModuleStatus::Registered => "registered",
        ModuleStatus::Starting => "starting",
        ModuleStatus::Active => "active",
        ModuleStatus::Stopping => "stopping",
        ModuleStatus::Stopped => "stopped",
        ModuleStatus::Failed => "failed",
    }
}

fn parse_status(s: &str) -> Option<ModuleStatus> {
    match s {
        "registered" => Some(ModuleStatus::Registered),
        "starting" => Some(ModuleStatus::Starting),
        "active" => Some(ModuleStatus::Active),
        "stopping" => Some(ModuleStatus::Stopping),
        "stopped" => Some(ModuleStatus::Stopped),
        "failed" => Some(ModuleStatus::Failed),
        _ => None,
    }
}
