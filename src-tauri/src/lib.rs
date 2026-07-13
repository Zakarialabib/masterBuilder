//! Master — Tauri v2 + Rust core.
//!
//! Boot order mirrors the sibling apps: panic hook -> tracing+ring buffer ->
//! db pool + migrations -> config -> auth seed -> module scan -> window mgr ->
//! manage state -> invoke handler.

pub mod app_state;
pub mod auth;
pub mod config;
pub mod db;
pub mod error;
pub mod ipc;
pub mod logging;
pub mod modules;
pub mod network;
pub mod queue;
pub mod windows;

use app_state::AppState;
use logging::LogRingBuffer;
use modules::ModuleRegistry;
use std::sync::Arc;
use tauri::Manager;
use tracing_subscriber::prelude::*;

/// Path to the bundled module manifests (mirrors module-manifests/ at repo root).
fn manifests_dir() -> std::path::PathBuf {
    // When running from the binary, manifests live next to it under `module-manifests`.
    // During dev they are at the workspace root.
    let candidates = [
        std::path::PathBuf::from("../../module-manifests"),
        std::path::PathBuf::from("module-manifests"),
    ];
    candidates
        .into_iter()
        .find(|p| p.exists())
        .unwrap_or_else(|| std::path::PathBuf::from("../../module-manifests"))
}

pub fn run() {
    // Panic hook -> ring buffer + log.
    let logs = Arc::new(LogRingBuffer::new(1000));
    std::panic::set_hook(Box::new({
        let logs = logs.clone();
        move |info| {
            let msg = info.to_string();
            logs.push(logging::LogEntry {
                ts: chrono::Utc::now().to_rfc3339(),
                level: "ERROR".into(),
                target: "panic".into(),
                message: msg,
                fields: Default::default(),
            });
        }
    }));

    // tracing subscriber with our ring layer.
    let ring_layer = logging::RingLayer { buffer: logs.clone() };
    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .with(ring_layer)
        .init();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .setup(move |app| {
            let handle = app.handle().clone();

            // DB
            let data_dir = app.path().app_data_dir().expect("app data dir");
            let db_path = data_dir.join("master.db");
            let db = db::open(&db_path)?;
            let migrations_dir = std::path::PathBuf::from("src/db/migrations");
            db::run_migrations(&db, &migrations_dir).ok();
            // Also try the repo-root migrations path when running from target/.
            if db::current_version(&db) == 0 {
                let alt = std::path::PathBuf::from("../../src-tauri/src/db/migrations");
                let _ = db::run_migrations(&db, &alt);
            }

            // Config
            let config = Arc::new(config::ConfigService::new(db.clone()));

            // Auth seed
            let local = auth::LocalProvider::new(db.clone());
            let _force = local.ensure_default_user().map_err(|e| e.to_string())?;

            // Modules
            let modules = Arc::new(ModuleRegistry::new(db.clone()));
            modules.scan(&manifests_dir());

            // Remaining services
            let network = Arc::new(network::NetworkService::new());
            let queue = Arc::new(queue::QueueService::new());
            let windows = Arc::new(windows::WindowManager::new(handle));
            let auth = Arc::new(auth::AuthState::default());

            app.manage(AppState {
                db,
                logs,
                config,
                auth,
                modules,
                network,
                queue,
                windows,
            });

            tracing::info!("Master core started");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // system
            ipc::ping,
            ipc::version,
            ipc::health,
            // logging
            ipc::log_recent,
            ipc::log_clear,
            ipc::log_event,
            // config
            ipc::config_get,
            ipc::config_set_flag,
            // auth
            ipc::auth_login,
            ipc::auth_logout,
            ipc::auth_session,
            ipc::auth_force_change_required,
            // network
            ipc::proxy_content,
            // queue
            ipc::queue_enqueue,
            ipc::queue_pending,
            // modules
            ipc::modules_list,
            ipc::module_status,
            ipc::module_ensure_active,
            ipc::module_start,
            ipc::module_stop,
            ipc::module_restart,
            // windows
            ipc::window_create,
            ipc::window_close,
            ipc::window_list,
            ipc::window_focus,
            // dynamic database (DatabaseBuilder / CrudBuilder)
            ipc::db_list_tables,
            ipc::db_describe_table,
            ipc::db_create_table,
            ipc::db_drop_table,
            ipc::db_select,
            ipc::db_insert,
            ipc::db_update,
            ipc::db_delete,
        ])
        .run(tauri::generate_context!())
        .expect("error while running master");
}
