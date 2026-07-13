//! Module registry with a real (persisted) lifecycle.
//!
//! Status transitions are persisted to a `module_status` table so activations
//! survive restarts — this is the concrete phase-G lifecycle MVP. True sidecar
//! process transport is deferred but the status machine + persistence here are
//! what the modules page drives.

use crate::db::DbPool;
use crate::error::AppError;
use master_modules::{ModuleClassification, ModuleInfo, ModuleManifest, ModuleStatus};
use rusqlite::OptionalExtension;
use std::collections::HashMap;
use std::path::Path;
use std::sync::RwLock;

const INIT_SQL: &str = "
CREATE TABLE IF NOT EXISTS module_status (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    error TEXT,
    updated_at TEXT NOT NULL
);";

pub struct ModuleRegistry {
    manifests: RwLock<HashMap<String, ModuleManifest>>,
    status: RwLock<HashMap<String, ModuleStatus>>,
    pool: DbPool,
}

impl ModuleRegistry {
    pub fn new(pool: DbPool) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(INIT_SQL);
        }
        Self {
            manifests: RwLock::new(HashMap::new()),
            status: RwLock::new(HashMap::new()),
            pool,
        }
    }

    /// Scan `<id>.json` manifests. Persisted status wins; otherwise default by
    /// `always_active`.
    pub fn scan(&self, dir: &Path) {
        if !dir.exists() {
            return;
        }
        let mut m = self.manifests.write().unwrap();
        let mut s = self.status.write().unwrap();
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
                    let persisted = self.load_status(&id);
                    let st = persisted.unwrap_or_else(|| {
                        if manifest.always_active {
                            ModuleStatus::Active
                        } else {
                            ModuleStatus::Registered
                        }
                    });
                    s.insert(id.clone(), st);
                    m.insert(id, manifest);
                }
                Err(e) => tracing::warn!("skip invalid manifest {:?}: {}", path, e),
            }
        }
        tracing::info!("scanned {} module manifests", m.len());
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
        row.and_then(|st| parse_status(&st))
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

    fn transition(&self, id: &str, to: ModuleStatus) -> Result<(), AppError> {
        if !self.manifests.read().unwrap().contains_key(id) {
            return Err(AppError::SubsystemNotFound(id.to_string()));
        }
        self.status.write().unwrap().insert(id.to_string(), to);
        self.save_status(id, to, None);
        Ok(())
    }

    pub fn list(&self) -> Vec<ModuleInfo> {
        let m = self.manifests.read().unwrap();
        let s = self.status.read().unwrap();
        m.values()
            .map(|mf| ModuleInfo {
                id: mf.id.clone(),
                name: mf.name.clone(),
                version: mf.version.clone(),
                classification: mf.classification,
                status: *s.get(&mf.id).unwrap_or(&ModuleStatus::Registered),
            })
            .collect()
    }

    pub fn status(&self, id: &str) -> Option<ModuleStatus> {
        self.status.read().unwrap().get(id).copied()
    }

    /// Begin starting a module. Real impls (sidecar) hook in here; for now we
    /// record the lifecycle transition and persist it.
    pub fn start(&self, id: &str) -> Result<(), AppError> {
        self.transition(id, ModuleStatus::Starting)?;
        // Simulate bring-up; mark active. Swap this for real worker spawn later.
        self.transition(id, ModuleStatus::Active)
    }

    pub fn stop(&self, id: &str) -> Result<(), AppError> {
        self.transition(id, ModuleStatus::Stopping)?;
        self.transition(id, ModuleStatus::Stopped)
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

    pub fn classifications(&self) -> Vec<ModuleClassification> {
        let m = self.manifests.read().unwrap();
        m.values().map(|mf| mf.classification).collect()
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
