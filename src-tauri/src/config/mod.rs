//! Application configuration service (mirrors `config.json` / `state.json`).
//! Persisted in the `storage` KV table; typed access on top of raw strings.

use crate::db::{kv_get, kv_set, DbPool};
use crate::error::AppError;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AppConfig {
    /// Tool toggles — which optional app-suite is active (signage|crm|...).
    pub active_suite: String,
    /// Feature flags mirror the sibling `FEATURE_FLAGS` / `ToolRegistry`.
    pub feature_flags: std::collections::HashMap<String, bool>,
    /// Theme persisted for the frontend.
    pub theme: String,
}

pub struct ConfigService {
    pool: DbPool,
}

impl ConfigService {
    pub fn new(pool: DbPool) -> Self {
        Self { pool }
    }

    pub fn load(&self) -> Result<AppConfig, AppError> {
        let conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        match kv_get(&conn, "app_config")? {
            Some(json) => Ok(serde_json::from_str(&json)?),
            None => {
                let def = AppConfig::default();
                self.save(&def)?;
                Ok(def)
            }
        }
    }

    pub fn save(&self, cfg: &AppConfig) -> Result<(), AppError> {
        let conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        kv_set(&conn, "app_config", &serde_json::to_string(cfg)?)?;
        Ok(())
    }

    pub fn get_flag(&self, key: &str) -> Result<bool, AppError> {
        Ok(self.load()?.feature_flags.get(key).copied().unwrap_or(false))
    }

    pub fn set_flag(&self, key: &str, value: bool) -> Result<(), AppError> {
        let mut cfg = self.load()?;
        cfg.feature_flags.insert(key.to_string(), value);
        self.save(&cfg)
    }
}
