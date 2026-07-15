//! Tauri-managed application state.

use crate::auth::AuthState;
use crate::automation::AutomationEngine;
use crate::config::ConfigService;
use crate::db::DbPool;
use crate::licensing::EntitlementEngine;
use crate::logging::LogRingBuffer;
use crate::models::ModelRegistry;
use crate::modules::ModuleRegistry;
use crate::network::NetworkService;
use crate::queue::QueueService;
use crate::rbac::RbacEngine;
use crate::windows::WindowManager;
use std::sync::Arc;

#[derive(Clone)]
pub struct AppState {
    pub db: DbPool,
    pub logs: Arc<LogRingBuffer>,
    pub config: Arc<ConfigService>,
    pub auth: Arc<AuthState>,
    pub modules: Arc<ModuleRegistry>,
    pub models: Arc<ModelRegistry>,
    pub automation: Arc<AutomationEngine>,
    pub network: Arc<NetworkService>,
    pub queue: Arc<QueueService>,
    pub windows: Arc<WindowManager>,
    pub licensing: Arc<EntitlementEngine>,
    pub rbac: Arc<RbacEngine>,
    /// Resolved `module-manifests/` directory (resource-aware in release
    /// builds, CWD-probe fallback in `tauri dev`). Computed once at boot.
    pub manifests_dir: std::path::PathBuf,
    /// Resolved `catalog/` directory (resource-aware in release builds, CWD-probe
    /// fallback in `tauri dev`). Computed once at boot.
    pub catalog_dir: std::path::PathBuf,
    /// Id of the seeded default admin user. Treated as a superuser by the
    /// RBAC boundary guard so the initial operator is never locked out once
    /// session-actor enforcement is on (see `ipc::require_feature`).
    pub admin_user_id: String,
}
