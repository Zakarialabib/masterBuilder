//! IPC commands. Every command returns `AppResult<T>` (Result<T, AppError>) so
//! `tauri-specta` generates a typed discriminated union on the TS side.

use crate::app_state::AppState;
use crate::automation::{AutomationRule, WebhookEndpoint};
use crate::error::AppError;
use master_modules::model::ModelDef;
use master_modules::{ModuleInfo, ModuleStatus};
use serde::{Deserialize, Serialize};

#[tauri::command]
pub async fn ping() -> String {
    "pong".into()
}

#[tauri::command]
pub async fn version(state: tauri::State<'_, AppState>) -> Result<VersionInfo, AppError> {
    Ok(VersionInfo {
        app: env!("CARGO_PKG_VERSION").into(),
        db_migration: crate::db::current_version(&state.db),
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionInfo {
    pub app: String,
    pub db_migration: u32,
}

#[tauri::command]
pub async fn health(state: tauri::State<'_, AppState>) -> Result<HealthStatus, AppError> {
    let db_ok = state.db.get().map(|_| true).unwrap_or(false);
    Ok(HealthStatus {
        db: db_ok,
        auth: true,
        modules: state.modules.list().len(),
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthStatus {
    pub db: bool,
    pub auth: bool,
    pub modules: usize,
}

// ---- System / logging ----

#[tauri::command]
pub async fn log_recent(
    n: Option<usize>,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<crate::logging::LogEntry>, AppError> {
    require_feature(&state, &current_actor(&state), "logs:read")?;
    Ok(state.logs.recent(n.unwrap_or(100)))
}

#[tauri::command]
pub fn log_clear(state: tauri::State<'_, AppState>) {
    if require_feature(&state, &current_actor(&state), "logs:write").is_err() {
        return;
    }
    state.logs.clear();
}

#[tauri::command]
pub fn log_stats(state: tauri::State<'_, AppState>) -> crate::logging::LogStats {
    state.logs.stats()
}

#[tauri::command]
pub fn log_event(
    level: String,
    target: String,
    message: String,
    state: tauri::State<'_, AppState>,
) {
    use std::collections::HashMap;
    state.logs.push(crate::logging::LogEntry {
        ts: chrono::Utc::now().to_rfc3339(),
        level,
        target,
        message,
        fields: HashMap::new(),
    });
}

// ---- Config ----

#[tauri::command]
pub async fn config_get(
    state: tauri::State<'_, AppState>,
) -> Result<crate::config::AppConfig, AppError> {
    require_feature(&state, &current_actor(&state), "config:read")?;
    state.config.load()
}

#[tauri::command]
pub async fn config_set_flag(
    key: String,
    value: bool,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "config:write")?;
    state.config.set_flag(&key, value)
}

// ---- Auth ----

#[tauri::command]
pub async fn auth_login(
    username: String,
    password: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::auth::Session, AppError> {
    let provider = state.auth.provider.clone();
    let session = provider
        .login(crate::auth::LoginCredentials::Local { username, password })
        .await?;
    *state.auth.current.write() = Some(session.clone());
    Ok(session)
}

#[tauri::command]
pub async fn auth_logout(token: String, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    let provider = state.auth.provider.clone();
    provider.logout(&token).await?;
    *state.auth.current.write() = None;
    Ok(())
}

#[tauri::command]
pub async fn auth_session(
    state: tauri::State<'_, AppState>,
) -> Result<Option<crate::auth::Session>, AppError> {
    Ok(state.auth.current.read().clone())
}

// ---- Phase D: user directory (multi-tenancy) ----

#[derive(Debug, Clone, Serialize)]
pub struct UserSummary {
    pub id: String,
    pub username: String,
    pub tenant_id: Option<String>,
    pub role: String,
}

#[tauri::command]
pub async fn user_list(state: tauri::State<'_, AppState>) -> Result<Vec<UserSummary>, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    let mut stmt = conn
        .prepare("SELECT id, username, tenant_id, role FROM users ORDER BY username")
        .map_err(|e| AppError::Database(e.to_string()))?;
    let rows = stmt
        .query_map([], |r| {
            Ok(UserSummary {
                id: r.get(0)?,
                username: r.get(1)?,
                tenant_id: r.get(2)?,
                role: r.get::<_, String>(3)?,
            })
        })
        .map_err(|e| AppError::Database(e.to_string()))?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| AppError::Database(e.to_string()))?);
    }
    Ok(out)
}

#[tauri::command]
pub async fn user_create(
    username: String,
    password: String,
    tenant_id: Option<String>,
    role: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<UserSummary, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    let hash =
        crate::auth::LocalProvider::hash(&password).map_err(|e| AppError::Auth(e.to_string()))?;
    let now = chrono::Utc::now().to_rfc3339();
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    conn.execute(
        "INSERT INTO users (id, username, password_hash, tenant_id, role, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![
            uuid::Uuid::new_v4().to_string(),
            username.clone(),
            hash,
            tenant_id.clone(),
            role.clone().unwrap_or_else(|| "user".into()),
            now,
            now
        ],
    )
    .map_err(|e| AppError::Database(e.to_string()))?;
    let id: String = conn
        .query_row(
            "SELECT id FROM users WHERE username = ?1",
            [username.clone()],
            |r| r.get(0),
        )
        .map_err(|e| AppError::Database(e.to_string()))?;
    Ok(UserSummary {
        id,
        username,
        tenant_id,
        role: role.unwrap_or_else(|| "user".into()),
    })
}

#[tauri::command]
pub async fn user_set_tenant(
    user_id: String,
    tenant_id: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    conn.execute(
        "UPDATE users SET tenant_id = ?1, updated_at = ?2 WHERE id = ?3 OR username = ?3",
        rusqlite::params![tenant_id, chrono::Utc::now().to_rfc3339(), user_id],
    )
    .map_err(|e| AppError::Database(e.to_string()))?;
    Ok(())
}

#[tauri::command]
pub async fn user_set_role(
    user_id: String,
    role: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    conn.execute(
        "UPDATE users SET role = ?1, updated_at = ?2 WHERE id = ?3 OR username = ?3",
        rusqlite::params![role, chrono::Utc::now().to_rfc3339(), user_id],
    )
    .map_err(|e| AppError::Database(e.to_string()))?;
    Ok(())
}

#[tauri::command]
pub async fn auth_force_change_required(
    state: tauri::State<'_, AppState>,
) -> Result<bool, AppError> {
    require_feature(&state, &current_actor(&state), "auth:read")?;
    use crate::db::kv_get;
    let conn = match state.db.get() {
        Ok(c) => c,
        Err(_) => return Ok(false),
    };
    Ok(kv_get(&conn, "force_pw_change")
        .ok()
        .flatten()
        .map(|v| v == "1")
        .unwrap_or(false))
}

// ---- Network / proxy ----

#[tauri::command]
pub async fn proxy_content(
    url: String,
    max_age: Option<u64>,
    force: Option<bool>,
    state: tauri::State<'_, AppState>,
) -> Result<crate::network::ProxyContentResult, AppError> {
    require_feature(&state, &current_actor(&state), "proxy:use")?;
    state
        .network
        .proxy_content(&url, max_age, force.unwrap_or(false))
        .await
}

// ---- Queue ----

#[tauri::command]
pub async fn queue_enqueue(
    queue: String,
    payload: serde_json::Value,
    state: tauri::State<'_, AppState>,
) -> Result<crate::queue::Job, AppError> {
    require_feature(&state, &current_actor(&state), "queue:write")?;
    Ok(state.queue.enqueue(&queue, payload))
}

#[tauri::command]
pub async fn queue_pending(
    queue: String,
    state: tauri::State<'_, AppState>,
) -> Result<usize, AppError> {
    require_feature(&state, &current_actor(&state), "queue:read")?;
    Ok(state.queue.pending(&queue))
}

#[tauri::command]
pub async fn queue_completed(
    queue: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<crate::queue::Job>, AppError> {
    require_feature(&state, &current_actor(&state), "queue:read")?;
    Ok(state.queue.completed(&queue).into_iter().collect())
}

// ---- Modules ----

#[tauri::command]
pub async fn modules_list(state: tauri::State<'_, AppState>) -> Result<Vec<ModuleInfo>, AppError> {
    require_feature(&state, &current_actor(&state), "module:read")?;
    Ok(state.modules.list())
}

/// Slim detail DTO for the generic module page: surfaces the manifest's
/// `tables` / `events` / `capabilities` / `config_fields` (the `ModuleInfo`
/// from `modules_list` omits them) so any of the 59 manifests renders
/// without a hand-written page.
#[derive(Debug, Clone, serde::Serialize)]
pub struct ModuleDetail {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub classification: master_modules::ModuleClassification,
    pub status: master_modules::ModuleStatus,
    pub capabilities: Vec<String>,
    pub tables: Vec<String>,
    pub events: Vec<String>,
    pub config_fields: Vec<master_modules::ConfigField>,
    /// How the module runs (embedded | sidecar | standalone).
    pub mode: master_modules::ModuleMode,
}

#[tauri::command]
pub async fn module_manifest(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<ModuleDetail, AppError> {
    require_feature(&state, &current_actor(&state), "module:read")?;
    let manifest = state
        .modules
        .manifest(&id)
        .ok_or_else(|| AppError::NotFound(format!("module '{id}'")))?;
    let status = state
        .modules
        .status(&id)
        .unwrap_or(master_modules::ModuleStatus::Registered);
    Ok(ModuleDetail {
        id: manifest.id.clone(),
        name: manifest.name.clone(),
        version: manifest.version.clone(),
        description: manifest.description.clone(),
        classification: manifest.classification,
        status,
        capabilities: manifest
            .capabilities
            .iter()
            .map(|c| format!("{c:?}").to_lowercase())
            .collect(),
        tables: manifest.tables.iter().map(|t| t.name.clone()).collect(),
        events: manifest.events.iter().map(|e| e.name.clone()).collect(),
        config_fields: manifest.config_fields.clone(),
        mode: manifest.mode,
    })
}

#[tauri::command]
pub async fn module_update_manifest(
    id: String,
    json: String,
    state: tauri::State<'_, AppState>,
) -> Result<master_modules::ModuleManifest, AppError> {
    require_feature(&state, &current_actor(&state), "module:control")?;
    state.modules.update_manifest(&id, &json)
}

#[tauri::command]
pub async fn module_status(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Option<ModuleStatus>, AppError> {
    require_feature(&state, &current_actor(&state), "module:read")?;
    Ok(state.modules.status(&id))
}

/// Gate 1 (SDK lifecycle parity): per-module health map (module id ->
/// `HealthStatus`). Gated read-only like the sibling `module_status` /
/// `modules_list` commands.
#[tauri::command]
pub async fn module_health(
    state: tauri::State<'_, AppState>,
) -> Result<std::collections::HashMap<String, master_modules::HealthStatus>, AppError> {
    require_feature(&state, &current_actor(&state), "module:read")?;
    Ok(state.modules.health())
}

// ── Phase P: Dynamic Models ──────────────────────────────────────────────

#[tauri::command]
pub async fn model_list(state: tauri::State<'_, AppState>) -> Result<Vec<ModelDef>, AppError> {
    require_feature(&state, &current_actor(&state), "model:read")?;
    state.models.list()
}

#[tauri::command]
pub async fn model_get(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<ModelDef, AppError> {
    require_feature(&state, &current_actor(&state), "model:read")?;
    state.models.get(&id)
}

#[tauri::command]
pub async fn model_save(def: ModelDef, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "model:write")?;
    state.models.save(&def)
}

#[tauri::command]
pub async fn model_ensure_table(
    id: String,
    drop_if_exists: Option<bool>,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "model:write")?;
    state
        .models
        .ensure_table(&id, drop_if_exists.unwrap_or(false))
}

#[tauri::command]
pub async fn model_delete(id: String, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "model:write")?;
    state.models.delete(&id)
}

// ── Phase S: Event surface + automation ───────────────────────────────────

#[tauri::command]
pub async fn automation_rule_list(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<AutomationRule>, AppError> {
    require_feature(&state, &current_actor(&state), "automation:read")?;
    state.automation.list_rules()
}

#[tauri::command]
pub async fn automation_rule_save(
    rule: AutomationRule,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "automation:write")?;
    state.automation.save_rule(&rule)
}

#[tauri::command]
pub async fn automation_rule_delete(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "automation:write")?;
    state.automation.delete_rule(&id)
}

#[tauri::command]
pub async fn webhook_list(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<WebhookEndpoint>, AppError> {
    require_feature(&state, &current_actor(&state), "automation:read")?;
    state.automation.list_webhooks()
}

#[tauri::command]
pub async fn webhook_save(
    endpoint: WebhookEndpoint,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "automation:write")?;
    state.automation.save_webhook(&endpoint)
}

#[tauri::command]
pub async fn webhook_delete(id: String, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "automation:write")?;
    state.automation.delete_webhook(&id)
}

#[tauri::command]
pub async fn event_publish(
    name: String,
    payload: serde_json::Value,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "automation:write")?;
    state.modules.bus().publish(&name, payload);
    Ok(())
}

#[tauri::command]
pub async fn event_log(
    limit: Option<u32>,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<(String, serde_json::Value, String)>, AppError> {
    require_feature(&state, &current_actor(&state), "automation:read")?;
    state.automation.recent_events(limit.unwrap_or(100))
}

// ── Phase Q: manifest signing ─────────────────────────────────────────────

#[tauri::command]
pub async fn module_sign(
    manifest: master_modules::ModuleManifest,
    state: tauri::State<'_, AppState>,
) -> Result<master_modules::ManifestSignature, AppError> {
    require_feature(&state, &current_actor(&state), "module:control")?;
    // Phase Q (dev): sign with the embedded dev key. Production must sign with
    // a real key ceremony key, never the dev key. Sign the canonical bytes
    // (signature field omitted) so verification against canonical_json matches.
    let json = manifest.canonical_json();
    Ok(master_modules::manifest::sign_manifest(
        &json,
        &master_modules::manifest::dev_signing_key(),
        "dev",
    ))
}

#[tauri::command]
pub async fn module_verify(
    manifest: master_modules::ModuleManifest,
    signature: master_modules::ManifestSignature,
    state: tauri::State<'_, AppState>,
) -> Result<bool, AppError> {
    require_feature(&state, &current_actor(&state), "module:read")?;
    let json = manifest.canonical_json();
    Ok(master_modules::manifest::dev_keyring().verify(&json, &signature))
}

/// Self-learning surface: expose the project's own knowledge base (docs/)
/// so the UI can read decisions/plans at runtime. Sandboxed to the docs dir
/// (resolved dev + bundled). No path traversal — only basename is accepted.
#[tauri::command]
pub async fn docs_list(state: tauri::State<'_, AppState>) -> Result<Vec<String>, AppError> {
    require_feature(&state, &current_actor(&state), "docs:read")?;
    let dir = docs_dir();
    let mut out = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for e in entries.flatten() {
            if let Some(name) = e.file_name().to_str() {
                if name.ends_with(".md") {
                    out.push(name.to_string());
                }
            }
        }
    }
    out.sort();
    Ok(out)
}

#[tauri::command]
pub async fn docs_read(
    name: String,
    state: tauri::State<'_, AppState>,
) -> Result<String, AppError> {
    require_feature(&state, &current_actor(&state), "docs:read")?;
    // basename only — block traversal
    let base = std::path::Path::new(&name)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| AppError::InvalidInput("invalid doc name".into()))?;
    if !base.ends_with(".md") {
        return Err(AppError::InvalidInput("only .md docs".into()));
    }
    let path = docs_dir().join(base);
    std::fs::read_to_string(&path).map_err(|e| AppError::NotFound(format!("doc {}: {e}", base)))
}

/// Resolve the docs directory: bundled resource (release) else repo docs/ (dev).
fn docs_dir() -> std::path::PathBuf {
    let candidates = [
        std::path::PathBuf::from("../../docs"),
        std::path::PathBuf::from("docs"),
        std::path::PathBuf::from("../docs"),
    ];
    for c in candidates {
        if c.is_dir() {
            return c;
        }
    }
    std::path::PathBuf::from("docs")
}

#[tauri::command]
pub async fn module_ensure_active(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "module:control")?;
    state.modules.ensure_active(&id)
}

#[tauri::command]
pub async fn module_start(id: String, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    // RBAC is now *enforced*: the actor is the logged-in user (if any), so a
    // non-admin session is denied unless it holds `module:control`. Pre-login /
    // boot flows have no session and fall back to the superuser admin actor.
    require_feature(&state, &current_actor(&state), "module:control")?;
    state.modules.start(&id)
}

#[tauri::command]
pub async fn module_stop(id: String, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "module:control")?;
    state.modules.stop(&id)
}

#[tauri::command]
pub async fn module_restart(id: String, state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "module:control")?;
    state.modules.restart(&id)
}

#[tauri::command]
pub async fn module_rescan(state: tauri::State<'_, AppState>) -> Result<usize, AppError> {
    require_feature(&state, &current_actor(&state), "module:control")?;
    // Re-derive the manifests dir the same way boot does, then rescan + restart
    // always-active modules. Returns the number of manifests now registered.
    let dir = state.manifests_dir.clone();
    state.modules.rescan(&dir);
    state.modules.start_active();
    Ok(state.modules.list().len())
}

// ── Per-module config persistence (key/value store) ─────────────────────────

#[tauri::command]
pub async fn config_set_module(
    module_id: String,
    key: String,
    value: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "config:write")?;
    state.modules.set_module_config(&module_id, &key, &value)
}

#[tauri::command]
pub async fn config_get_module(
    module_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<std::collections::HashMap<String, String>, AppError> {
    require_feature(&state, &current_actor(&state), "config:read")?;
    state.modules.get_module_config(&module_id)
}

// ── RBAC boundary guard (enforced) ─────────────────────────────────────────
//
// Module lifecycle commands now resolve the **real** session actor and consult
// RBAC, so a non-admin user is actually denied unless it holds `module:control`.
// The seeded default admin (and pre-login boot flows, which have no session) are
// treated as superuser so the initial operator and boot are unaffected. NOTE:
// spreading this guard to every IPC command (gating db_query, catalog_install,
// etc.) is the next serialized step flagged in DECISIONS §42 — module lifecycle
// is the first *enforced* slice of the boundary.

/// The actor id assumed for non-session flows (boot/auto-start). Treated as the
/// superuser so existing boot flows are unaffected.
const DEFAULT_ADMIN_ACTOR: &str = "admin";

/// Resolve the actor for a lifecycle IPC. If a session is active we use the
/// logged-in user's id so RBAC is genuinely enforced; pre-login / boot flows
/// have no session and fall back to the superuser admin actor.
pub(crate) fn current_actor(state: &AppState) -> String {
    state
        .auth
        .current
        .read()
        .as_ref()
        .map(|s| s.user_id.clone())
        .unwrap_or_else(|| DEFAULT_ADMIN_ACTOR.to_string())
}

/// Enforce that `actor_id` holds a role granting `feature`, else return
/// `AppError::Forbidden`. The hardcoded default admin actor and the seeded
/// default admin user are short-circuited to allowed (superuser), so boot and
/// the initial operator work; every other actor is checked against RBAC.
pub(crate) fn require_feature(
    state: &AppState,
    actor_id: &str,
    feature: &str,
) -> Result<(), AppError> {
    if actor_id == DEFAULT_ADMIN_ACTOR || actor_id == state.admin_user_id {
        return Ok(());
    }
    let allowed = state
        .rbac
        .check(actor_id, feature)
        .map_err(|e| AppError::Internal(format!("rbac check: {e}")))?;
    if allowed {
        Ok(())
    } else {
        Err(AppError::Forbidden(format!(
            "actor '{actor_id}' lacks feature '{feature}'"
        )))
    }
}

// ---- Windows ----

#[tauri::command]
pub async fn window_create(
    label: String,
    title: String,
    route: String,
    width: Option<u32>,
    height: Option<u32>,
    state: tauri::State<'_, AppState>,
) -> Result<crate::windows::WindowInfo, AppError> {
    require_feature(&state, &current_actor(&state), "window:manage")?;
    state.windows.create(&label, &title, &route, width, height)
}

#[tauri::command]
pub async fn window_close(
    label: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "window:manage")?;
    state.windows.close(&label)
}

#[tauri::command]
pub async fn window_list(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<crate::windows::WindowInfo>, AppError> {
    require_feature(&state, &current_actor(&state), "window:manage")?;
    Ok(state.windows.list())
}

#[tauri::command]
pub async fn window_focus(
    label: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "window:manage")?;
    state.windows.focus(&label)
}

// ---- Dynamic database (DatabaseBuilder / CrudBuilder) ----

#[tauri::command]
pub async fn db_list_tables(state: tauri::State<'_, AppState>) -> Result<Vec<String>, AppError> {
    require_feature(&state, &current_actor(&state), "data:read")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::list_tables(&conn)
}

#[tauri::command]
pub async fn db_describe_table(
    table: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::db::TableInfo, AppError> {
    require_feature(&state, &current_actor(&state), "data:read")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::describe_table(&conn, &table)
}

#[tauri::command]
pub async fn db_create_table(
    req: crate::db::CreateTableRequest,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "data:schema")?;
    let mut conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::create_table(&mut conn, &req)
}

#[tauri::command]
pub async fn db_drop_table(
    table: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "data:schema")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::drop_table(&conn, &table)
}

#[tauri::command]
pub async fn db_reset(state: tauri::State<'_, AppState>) -> Result<u32, AppError> {
    require_feature(&state, &current_actor(&state), "system:admin")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::drop_all_tables(&conn)
}

#[tauri::command]
pub async fn config_reset(state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "config:write")?;
    state.config.reset()
}

#[tauri::command]
pub async fn db_select(
    table: String,
    limit: Option<u32>,
    offset: Option<u32>,
    state: tauri::State<'_, AppState>,
) -> Result<crate::db::QueryResult, AppError> {
    require_feature(&state, &current_actor(&state), "data:read")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::select_rows(&conn, &table, limit.unwrap_or(50), offset.unwrap_or(0))
}

#[tauri::command]
pub async fn db_query(
    req: crate::db::QueryRequest,
    state: tauri::State<'_, AppState>,
) -> Result<crate::db::QueryResult, AppError> {
    require_feature(&state, &current_actor(&state), "data:read")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::query(&conn, &req)
}

#[tauri::command]
pub async fn db_insert(
    table: String,
    values: std::collections::HashMap<String, serde_json::Value>,
    state: tauri::State<'_, AppState>,
) -> Result<u64, AppError> {
    require_feature(&state, &current_actor(&state), "data:write")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::insert_row(&conn, &table, &values)
}

#[tauri::command]
pub async fn db_update(
    table: String,
    id: i64,
    values: std::collections::HashMap<String, serde_json::Value>,
    state: tauri::State<'_, AppState>,
) -> Result<u64, AppError> {
    require_feature(&state, &current_actor(&state), "data:write")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::update_row(&conn, &table, id, &values)
}

#[tauri::command]
pub async fn db_delete(
    table: String,
    id: i64,
    state: tauri::State<'_, AppState>,
) -> Result<u64, AppError> {
    require_feature(&state, &current_actor(&state), "data:write")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::delete_row(&conn, &table, id)
}

#[tauri::command]
pub async fn db_import_file(
    req: DbImportRequest,
    state: tauri::State<'_, AppState>,
) -> Result<DbImportResult, AppError> {
    require_feature(&state, &current_actor(&state), "data:write")?;
    let mut conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::import_file(&mut conn, &req)
}

// ---- Phase H: block persistence (storage for the user-owned BlockEditor) ----

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockRecord {
    pub id: String,
    pub block_type: String,
    pub title: Option<String>,
    pub content: Option<String>,
    pub meta: Option<String>,
    pub page_id: Option<String>,
    pub position: i64,
    pub updated_at: String,
}

#[tauri::command]
pub async fn block_save(
    id: String,
    block_type: String,
    title: Option<String>,
    content: Option<String>,
    meta: Option<String>,
    page_id: Option<String>,
    position: Option<i64>,
    state: tauri::State<'_, AppState>,
) -> Result<BlockRecord, AppError> {
    require_feature(&state, &current_actor(&state), "data:write")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    let now = chrono::Utc::now().to_rfc3339();
    let pos = position.unwrap_or(0);
    conn.execute(
        "INSERT INTO blocks (id, type, title, content, meta, page_id, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
         ON CONFLICT(id) DO UPDATE SET
           type = ?2, title = ?3, content = ?4, meta = ?5, page_id = ?6,
           position = ?7, updated_at = ?8",
        rusqlite::params![id, block_type, title, content, meta, page_id, pos, now],
    )
    .map_err(|e| AppError::Database(e.to_string()))?;
    Ok(BlockRecord {
        id,
        block_type,
        title,
        content,
        meta,
        page_id,
        position: pos,
        updated_at: now,
    })
}

#[tauri::command]
pub async fn block_list(
    page_id: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<BlockRecord>, AppError> {
    require_feature(&state, &current_actor(&state), "data:read")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    let mut stmt = if let Some(pid) = &page_id {
        conn.prepare(
            "SELECT id, type, title, content, meta, page_id, position, updated_at \
             FROM blocks WHERE page_id = ?1 ORDER BY position, updated_at",
        )
        .map_err(|e| AppError::Database(e.to_string()))?
    } else {
        conn.prepare(
            "SELECT id, type, title, content, meta, page_id, position, updated_at \
             FROM blocks ORDER BY page_id, position, updated_at",
        )
        .map_err(|e| AppError::Database(e.to_string()))?
    };
    let params: Vec<&dyn rusqlite::ToSql> = if page_id.is_some() {
        vec![&page_id]
    } else {
        vec![]
    };
    let rows = stmt
        .query_map(rusqlite::params_from_iter(params.iter().copied()), |r| {
            Ok(BlockRecord {
                id: r.get(0)?,
                block_type: r.get(1)?,
                title: r.get(2)?,
                content: r.get(3)?,
                meta: r.get(4)?,
                page_id: r.get(5)?,
                position: r.get(6)?,
                updated_at: r.get(7)?,
            })
        })
        .map_err(|e| AppError::Database(e.to_string()))?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| AppError::Database(e.to_string()))?);
    }
    Ok(out)
}

/// V1 (migrations & file import) — import request.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DbImportRequest {
    /// Import kind — drives the executor.
    pub kind: DbImportKind,
    /// File content as text (`.sql` statements, `.json` bundle) or base64
    /// (`.db`/`.sqlite` binary). The UI reads the dropped file and passes it here.
    pub content: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum DbImportKind {
    Sql,
    Db,
    Bundle,
}

/// V1 result summary surfaced to the UI after a staged import.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DbImportResult {
    pub statements: u32,
    pub tables: Vec<String>,
}

#[tauri::command]
pub async fn db_add_index(
    table: String,
    name: String,
    columns: Vec<String>,
    unique: Option<bool>,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "data:schema")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::add_index(&conn, &table, &name, &columns, unique.unwrap_or(false))
}

#[tauri::command]
pub async fn db_add_column(
    table: String,
    column: String,
    r#type: String,
    nullable: Option<bool>,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "data:schema")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::add_column(&conn, &table, &column, &r#type, nullable.unwrap_or(true))
}

#[tauri::command]
pub async fn db_drop_column(
    table: String,
    column: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "data:schema")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::drop_column(&conn, &table, &column)
}

#[tauri::command]
pub async fn db_add_foreign_key(
    table: String,
    column: String,
    ref_table: String,
    ref_column: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "data:schema")?;
    let conn = state
        .db
        .get()
        .map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::add_foreign_key(&conn, &table, &column, &ref_table, &ref_column)
}

// ---- Licensing / entitlements (phase I) ----

#[tauri::command]
pub async fn license_status(
    state: tauri::State<'_, AppState>,
) -> Result<crate::licensing::LicenseStatus, AppError> {
    require_feature(&state, &current_actor(&state), "license:read")?;
    Ok(state.licensing.status())
}

#[tauri::command]
pub async fn license_activate(
    key: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::licensing::LicenseStatus, AppError> {
    require_feature(&state, &current_actor(&state), "license:write")?;
    state.licensing.activate(&key)
}

#[tauri::command]
pub async fn entitlement_check(
    feature: String,
    state: tauri::State<'_, AppState>,
) -> Result<bool, AppError> {
    require_feature(&state, &current_actor(&state), "license:read")?;
    Ok(state.licensing.check(&feature))
}

// ---- RBAC (phase T, first slice) ----

#[tauri::command]
pub async fn rbac_list_roles(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<crate::rbac::Role>, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.list_roles()
}

#[tauri::command]
pub async fn rbac_create_role(
    id: String,
    name: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::rbac::Role, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.create_role(&id, &name)
}

#[tauri::command]
pub async fn rbac_grant_entitlement(
    role_id: String,
    feature: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::rbac::Role, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.grant_entitlement(&role_id, &feature)
}

#[tauri::command]
pub async fn rbac_revoke_entitlement(
    role_id: String,
    feature: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::rbac::Role, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.revoke_entitlement(&role_id, &feature)
}

#[tauri::command]
pub async fn rbac_assign_role(
    actor_id: String,
    role_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.assign_role(&actor_id, &role_id)
}

#[tauri::command]
pub async fn rbac_unassign_role(
    actor_id: String,
    role_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.unassign_role(&actor_id, &role_id)
}

#[tauri::command]
pub async fn rbac_check(
    actor_id: String,
    feature: String,
    state: tauri::State<'_, AppState>,
) -> Result<bool, AppError> {
    require_feature(&state, &current_actor(&state), "rbac:admin")?;
    state.rbac.check(&actor_id, &feature)
}
