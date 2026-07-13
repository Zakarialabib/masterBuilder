//! IPC commands. Every command returns `AppResult<T>` (Result<T, AppError>) so
//! `tauri-specta` generates a typed discriminated union on the TS side.

use crate::app_state::AppState;
use crate::auth::AuthProvider;
use crate::error::AppError;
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
    Ok(state.logs.recent(n.unwrap_or(100)))
}

#[tauri::command]
pub fn log_clear(state: tauri::State<'_, AppState>) {
    state.logs.clear();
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
pub async fn config_get(state: tauri::State<'_, AppState>) -> Result<crate::config::AppConfig, AppError> {
    state.config.load()
}

#[tauri::command]
pub async fn config_set_flag(
    key: String,
    value: bool,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.config.set_flag(&key, value)
}

// ---- Auth ----

#[tauri::command]
pub async fn auth_login(
    username: String,
    password: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::auth::Session, AppError> {
    let provider = crate::auth::LocalProvider::new(state.db.clone());
    let session = provider
        .login(crate::auth::LoginCredentials::Local { username, password })
        .await?;
    *state.auth.current.write().unwrap() = Some(session.clone());
    Ok(session)
}

#[tauri::command]
pub async fn auth_logout(
    token: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    let provider = crate::auth::LocalProvider::new(state.db.clone());
    provider.logout(&token).await?;
    *state.auth.current.write().unwrap() = None;
    Ok(())
}

#[tauri::command]
pub async fn auth_session(
    state: tauri::State<'_, AppState>,
) -> Result<Option<crate::auth::Session>, AppError> {
    Ok(state.auth.current.read().unwrap().clone())
}

#[tauri::command]
pub async fn auth_force_change_required(state: tauri::State<'_, AppState>) -> Result<bool, AppError> {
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
    state.network.proxy_content(&url, max_age, force.unwrap_or(false)).await
}

// ---- Queue ----

#[tauri::command]
pub async fn queue_enqueue(
    queue: String,
    payload: serde_json::Value,
    state: tauri::State<'_, AppState>,
) -> Result<crate::queue::Job, AppError> {
    Ok(state.queue.enqueue(&queue, payload))
}

#[tauri::command]
pub async fn queue_pending(
    queue: String,
    state: tauri::State<'_, AppState>,
) -> Result<usize, AppError> {
    Ok(state.queue.pending(&queue))
}

// ---- Modules ----

#[tauri::command]
pub async fn modules_list(state: tauri::State<'_, AppState>) -> Result<Vec<ModuleInfo>, AppError> {
    Ok(state.modules.list())
}

#[tauri::command]
pub async fn module_status(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Option<ModuleStatus>, AppError> {
    Ok(state.modules.status(&id))
}

#[tauri::command]
pub async fn module_ensure_active(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.modules.ensure_active(&id)
}

#[tauri::command]
pub async fn module_start(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.modules.start(&id)
}

#[tauri::command]
pub async fn module_stop(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.modules.stop(&id)
}

#[tauri::command]
pub async fn module_restart(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.modules.restart(&id)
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
    state.windows.create(&label, &title, &route, width, height)
}

#[tauri::command]
pub async fn window_close(
    label: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.windows.close(&label)
}

#[tauri::command]
pub async fn window_list(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<crate::windows::WindowInfo>, AppError> {
    Ok(state.windows.list())
}

#[tauri::command]
pub async fn window_focus(
    label: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    state.windows.focus(&label)
}

// ---- Dynamic database (DatabaseBuilder / CrudBuilder) ----

#[tauri::command]
pub async fn db_list_tables(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<String>, AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::list_tables(&conn)
}

#[tauri::command]
pub async fn db_describe_table(
    table: String,
    state: tauri::State<'_, AppState>,
) -> Result<crate::db::TableInfo, AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::describe_table(&conn, &table)
}

#[tauri::command]
pub async fn db_create_table(
    req: crate::db::CreateTableRequest,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::create_table(&conn, &req)
}

#[tauri::command]
pub async fn db_drop_table(
    table: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::drop_table(&conn, &table)
}

#[tauri::command]
pub async fn db_select(
    table: String,
    limit: Option<u32>,
    offset: Option<u32>,
    state: tauri::State<'_, AppState>,
) -> Result<crate::db::QueryResult, AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::select_rows(&conn, &table, limit.unwrap_or(50), offset.unwrap_or(0))
}

#[tauri::command]
pub async fn db_insert(
    table: String,
    values: std::collections::HashMap<String, serde_json::Value>,
    state: tauri::State<'_, AppState>,
) -> Result<u64, AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::insert_row(&conn, &table, &values)
}

#[tauri::command]
pub async fn db_update(
    table: String,
    id: i64,
    values: std::collections::HashMap<String, serde_json::Value>,
    state: tauri::State<'_, AppState>,
) -> Result<u64, AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::update_row(&conn, &table, id, &values)
}

#[tauri::command]
pub async fn db_delete(
    table: String,
    id: i64,
    state: tauri::State<'_, AppState>,
) -> Result<u64, AppError> {
    let conn = state.db.get().map_err(|e| AppError::Database(e.to_string()))?;
    crate::db::delete_row(&conn, &table, id)
}
