//! Master — Tauri v2 + Rust core.
//!
//! Boot order mirrors the sibling apps: panic hook -> tracing+ring buffer ->
//! db pool + migrations -> config -> auth seed -> module scan -> window mgr ->
//! manage state -> invoke handler.

pub mod app_state;
pub mod auth;
pub mod automation;
pub mod catalog;
pub mod config;
pub mod db;
pub mod error;
pub mod ipc;
pub mod licensing;
pub mod logging;
pub mod models;
pub mod modules;
pub mod network;
pub mod queue;
pub mod rbac;
pub mod windows;

use app_state::AppState;
use automation::AutomationEngine;
use logging::LogRingBuffer;
use models::ModelRegistry;
use modules::ModuleRegistry;
use std::sync::Arc;
use tauri::Manager;
use tracing_subscriber::prelude::*;

/// Resolve the module-manifests directory. In release builds they are bundled
/// via `tauri.conf.json` `bundle.resources` into the resource dir; resolve
/// from there first. Falls back to the `tauri dev` CWD-probe chain
/// (workspace-root then repo-root) so dev keeps working.
fn manifests_dir(app: &tauri::AppHandle) -> std::path::PathBuf {
    if let Ok(res) = app.path().resource_dir() {
        let bundled = res.join("module-manifests");
        if bundled.exists() {
            return bundled;
        }
    }
    manifests_dir_probe()
}

/// Resolve the module-manifests directory. In release builds they are bundled
/// via `tauri.conf.json` `bundle.resources`; for `tauri dev` the CWD-probe
/// chain (workspace-root then repo-root) resolves them. No `AppHandle` needed
/// so it can be reused by IPC commands that only hold `State`.
fn manifests_dir_probe() -> std::path::PathBuf {
    let candidates = [
        std::path::PathBuf::from("../../module-manifests"),
        std::path::PathBuf::from("module-manifests"),
    ];
    candidates
        .into_iter()
        .find(|p| p.exists())
        .unwrap_or_else(|| std::path::PathBuf::from("../../module-manifests"))
}

/// Resolve the catalog directory. In release builds it is bundled via
/// `tauri.conf.json` `bundle.resources` into the resource dir; resolve from
/// there first. Falls back to the `tauri dev` CWD-probe chain so dev keeps
/// working. Mirrors `manifests_dir`.
fn catalog_dir(app: &tauri::AppHandle) -> std::path::PathBuf {
    if let Ok(res) = app.path().resource_dir() {
        let bundled = res.join("catalog");
        if bundled.exists() {
            return bundled;
        }
    }
    catalog_dir_probe()
}

/// CWD-probe fallback for the catalog directory (used when no resource dir is
/// available, e.g. `tauri dev`).
fn catalog_dir_probe() -> std::path::PathBuf {
    let candidates = [
        std::path::PathBuf::from("../../catalog"),
        std::path::PathBuf::from("catalog"),
        std::path::PathBuf::from("../catalog"),
    ];
    candidates
        .into_iter()
        .find(|p| p.exists())
        .unwrap_or_else(|| std::path::PathBuf::from("../../catalog"))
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
    let ring_layer = logging::RingLayer {
        buffer: logs.clone(),
    };
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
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

            // Migrations are bundled at compile time (no CWD probe in release).
            db::run_migrations(&db, db::BUNDLED_MIGRATIONS)
                .map_err(|e| format!("migration failed: {e}"))?;

            // Config
            let config = Arc::new(config::ConfigService::new(db.clone()));

            // Auth seed
            let local = auth::LocalProvider::new(db.clone());
            let _force = local.ensure_default_user().map_err(|e| e.to_string())?;
            let auth = Arc::new(auth::AuthState::new(
                Arc::new(local) as Arc<dyn auth::AuthProvider>
            ));
            let network = Arc::new(network::NetworkService::new());
            let queue = Arc::new(queue::QueueService::new());
            let windows = Arc::new(windows::WindowManager::new(handle.clone()));
            let licensing = Arc::new(licensing::EntitlementEngine::new(db.clone()));
            let rbac = Arc::new(rbac::RbacEngine::new(db.clone()));

            // Resolve the seeded default admin's id so the RBAC boundary guard
            // can treat it as a superuser (keeps the initial operator working
            // once module-lifecycle commands enforce RBAC against the session
            // actor). Falls back to the "admin" username if the row is missing.
            let admin_user_id = db
                .get()
                .ok()
                .and_then(|conn| {
                    conn.query_row(
                        "SELECT id FROM users WHERE username = 'admin' LIMIT 1",
                        [],
                        |r| r.get::<_, String>(0),
                    )
                    .ok()
                })
                .unwrap_or_else(|| "admin".to_string());

            // Modules (registry + trait-based module scan). Needs config +
            // licensing for the host capability transport.
            let manifests_dir = manifests_dir(&handle);
            let catalog_dir = catalog_dir(&handle);
            let modules = Arc::new(ModuleRegistry::new(
                db.clone(),
                config.clone(),
                licensing.clone(),
            ));
            modules.scan(&manifests_dir);
            // Bring always-active / previously-active modules online so the
            // module system is live at boot (not just discovered).
            modules.start_active();

            // Phase P: Dynamic Model registry (persists ModelDefs + builds tables).
            let models = Arc::new(ModelRegistry::new(db.clone()));
            // Autonomous bootstrap: seed a demo model + rows on first launch, then
            // build every persisted model's table so dynamic data is live on open.
            let _ = models.seed_demo();
            let _ = models.ensure_all();

            // Phase S: event surface + automation engine. Attaches to the
            // shared event bus as a cross-cutting EventHandler so every event
            // fans out to webhooks + automation rules + the event log.
            let automation = Arc::new(AutomationEngine::new(
                db.clone(),
                network.clone(),
                modules.bus(),
                modules.host_transport(),
            ));
            modules.bus().add_handler(automation.clone());

            // Background job worker for the default queue (email/AI/media jobs).
            // A real module would register a worker with its own handler.
            queue.start_worker("default", |payload| {
                tracing::info!("processing job: {}", payload);
                // Skeleton: accept any payload; real handlers do the work.
                if payload
                    .get("fail")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false)
                {
                    return Err("simulated failure".into());
                }
                Ok(())
            });

            app.manage(AppState {
                db,
                logs,
                config,
                auth,
                modules,
                models,
                automation,
                network,
                queue,
                windows,
                licensing,
                rbac,
                manifests_dir,
                catalog_dir,
                admin_user_id,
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
            ipc::log_stats,
            ipc::log_event,
            // config
            ipc::config_get,
            ipc::config_set_flag,
            ipc::config_reset,
            // auth
            ipc::auth_login,
            ipc::auth_logout,
            ipc::auth_session,
            ipc::auth_force_change_required,
            // Phase D: user directory (multi-tenancy)
            ipc::user_list,
            ipc::user_create,
            ipc::user_set_tenant,
            ipc::user_set_role,
            // network
            ipc::proxy_content,
            // queue
            ipc::queue_enqueue,
            ipc::queue_pending,
            ipc::queue_completed,
            // per-module config persistence
            ipc::config_set_module,
            ipc::config_get_module,
            // modules
            ipc::modules_list,
            ipc::module_manifest,
            ipc::module_status,
            ipc::module_health,
            ipc::module_ensure_active,
            ipc::module_start,
            ipc::module_stop,
            ipc::module_restart,
            ipc::module_rescan,
            ipc::module_update_manifest,
            // R capstone (first slice): local catalog + marketplace install
            catalog::catalog_list,
            catalog::catalog_install,
            catalog::catalog_install_remote,
            catalog::catalog_fetch,
            catalog::catalog_registry_fetch,
            // phase P: dynamic models
            ipc::model_list,
            ipc::model_get,
            ipc::model_save,
            ipc::model_ensure_table,
            ipc::model_delete,
            // phase S: event surface + automation
            ipc::automation_rule_list,
            ipc::automation_rule_save,
            ipc::automation_rule_delete,
            ipc::webhook_list,
            ipc::webhook_save,
            ipc::webhook_delete,
            ipc::event_publish,
            ipc::event_log,
            // phase Q: manifest signing
            ipc::module_sign,
            ipc::module_verify,
            // self-learning: in-app knowledge base (docs/)
            ipc::docs_list,
            ipc::docs_read,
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
            ipc::db_reset,
            ipc::db_select,
            ipc::db_query,
            ipc::db_import_file,
            // Phase H: block persistence
            ipc::block_save,
            ipc::block_list,
            ipc::db_update,
            ipc::db_delete,
            ipc::db_add_index,
            ipc::db_add_column,
            ipc::db_drop_column,
            ipc::db_add_foreign_key,
            ipc::db_import_file,
            // licensing / entitlements
            ipc::license_status,
            ipc::license_activate,
            ipc::entitlement_check,
            // RBAC (phase T, first slice)
            ipc::rbac_list_roles,
            ipc::rbac_create_role,
            ipc::rbac_grant_entitlement,
            ipc::rbac_revoke_entitlement,
            ipc::rbac_assign_role,
            ipc::rbac_unassign_role,
            ipc::rbac_check,
        ])
        .run(tauri::generate_context!())
        .expect("error while running master");
}
