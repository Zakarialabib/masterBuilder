//! Typed application error. Mirrors the `errors.json` / `error.json` manifest
//! variants exactly so the IPC boundary shape is stable across masterBuilder builds.

use serde::{Deserialize, Serialize};

/// Error kind — single source of truth for `AppError`.
#[derive(Debug, thiserror::Error, Serialize, Deserialize, Clone, PartialEq, Eq)]
#[serde(tag = "kind", content = "message")]
pub enum AppError {
    #[error("database error: {0}")]
    Database(String),
    #[error("io error: {0}")]
    Io(String),
    #[error("serialization error: {0}")]
    Serialization(String),
    #[error("network error: {0}")]
    Network(String),
    #[error("auth error: {0}")]
    Auth(String),
    #[error("not found: {0}")]
    NotFound(String),
    #[error("forbidden: {0}")]
    Forbidden(String),
    #[error("invalid input: {0}")]
    InvalidInput(String),
    #[error("timeout: {0}")]
    Timeout(String),
    #[error("busy: {0}")]
    Busy(String),
    #[error("internal error: {0}")]
    Internal(String),
    #[error("subsystem inactive: {0}")]
    SubsystemInactive(String),
    #[error("subsystem unavailable: {0}")]
    SubsystemUnavailable(String),
    #[error("subsystem not found: {0}")]
    SubsystemNotFound(String),
}

/// What the frontend receives at the IPC boundary. `tauri-specta` turns every
/// `Result<T, AppError>` command into a discriminated union on the TS side.
pub type AppResult<T> = Result<T, AppError>;

/// Adapter helpers so low-level errors convert to `AppError` at the boundary.
impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        AppError::Database(e.to_string())
    }
}
impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        AppError::Io(e.to_string())
    }
}
impl From<serde_json::Error> for AppError {
    fn from(e: serde_json::Error) -> Self {
        AppError::Serialization(e.to_string())
    }
}
impl From<reqwest::Error> for AppError {
    fn from(e: reqwest::Error) -> Self {
        AppError::Network(e.to_string())
    }
}
impl From<anyhow::Error> for AppError {
    fn from(e: anyhow::Error) -> Self {
        AppError::Internal(e.to_string())
    }
}
