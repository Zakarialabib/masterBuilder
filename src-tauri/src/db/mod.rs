//! SQLite connection pool with WAL + migration runner (mirrors `database.json`).

pub mod dynamic;

pub use dynamic::{
    ColumnDef, ColumnMeta, CreateTableRequest, QueryResult, TableInfo, create_table, delete_row,
    describe_table, drop_table, insert_row, list_tables, select_rows, update_row,
    validate_identifier,
};

use crate::error::AppError;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use rusqlite::OptionalExtension;
use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::Connection;
use std::path::Path;

pub type DbPool = Pool<SqliteConnectionManager>;
pub type DbConn = r2d2::PooledConnection<SqliteConnectionManager>;

/// Open (or create) a pooled SQLite database at `path` with WAL + sane pragmas.
pub fn open(path: &Path) -> Result<DbPool, AppError> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| AppError::Io(e.to_string()))?;
    }
    let manager = SqliteConnectionManager::file(path)
        .with_init(|c: &mut Connection| apply_pragmas(c));
    let pool = Pool::builder()
        .max_size(8)
        .connection_timeout(std::time::Duration::from_secs(10))
        .build(manager)
        .map_err(|e| AppError::Database(e.to_string()))?;
    Ok(pool)
}

fn apply_pragmas(c: &mut Connection) -> Result<(), rusqlite::Error> {
    c.execute_batch(
        "PRAGMA journal_mode = WAL;",
        // busy_timeout avoids SQLITE_BUSY under multi-window/contention.
    )?;
    c.execute_batch("PRAGMA busy_timeout = 5000;")?;
    c.execute_batch("PRAGMA foreign_keys = ON;")?;
    Ok(())
}

/// Minimal migration runner. Walks `migrations/*.sql`, applies unapplied in a
/// transaction, records each in `schema_migrations`. No external dep.
pub fn run_migrations(pool: &DbPool, dir: &Path) -> Result<(), AppError> {
    let mut conn = pool.get().map_err(|e| AppError::Database(e.to_string()))?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
        );",
    )?;

    let mut versions: Vec<u32> = {
        let mut stmt = conn.prepare("SELECT version FROM schema_migrations")?;
        let rows = stmt.query_map([], |r| r.get::<_, u32>(0))?;
        rows.collect::<Result<Vec<_>, _>>()?
    };
    versions.sort();

    if !dir.exists() {
        return Ok(());
    }
    let mut files: Vec<_> = std::fs::read_dir(dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().map(|x| x == "sql").unwrap_or(false))
        .collect();
    files.sort();

    for f in files {
        let name = f.file_stem().unwrap_or_default().to_string_lossy().to_string();
        let version: u32 = name
            .split('_')
            .next()
            .and_then(|s| s.parse().ok())
            .ok_or_else(|| AppError::Internal(format!("bad migration name: {}", name)))?;
        if versions.contains(&version) {
            continue;
        }
        let sql = std::fs::read_to_string(&f)?;
        let tx = conn.transaction()?;
        tx.execute_batch(&sql)?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
            rusqlite::params![version, chrono::Utc::now().to_rfc3339()],
        )?;
        tx.commit()?;
        tracing::info!("applied migration v{}", version);
        versions.push(version);
    }
    Ok(())
}

pub fn current_version(pool: &DbPool) -> u32 {
    pool.get()
        .ok()
        .and_then(|c| {
            c.query_row(
                "SELECT COALESCE(MAX(version),0) FROM schema_migrations",
                [],
                |r| r.get::<_, u32>(0),
            )
            .ok()
        })
        .unwrap_or(0)
}

/// Simple KV helper backed by the `storage` table (used by config).
pub fn kv_get(conn: &DbConn, key: &str) -> Result<Option<String>, AppError> {
    Ok(conn
        .query_row(
            "SELECT value FROM storage WHERE key = ?1",
            [key],
            |r| r.get::<_, String>(0),
        )
        .optional()?)
}

pub fn kv_set(conn: &DbConn, key: &str, value: &str) -> Result<(), AppError> {
    conn.execute(
        "INSERT INTO storage (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3",
        rusqlite::params![key, value, chrono::Utc::now().to_rfc3339()],
    )?;
    Ok(())
}

/// Module table registration lock (single-process migration guard).
pub struct MigrationLock {
    inner: Mutex<()>,
}
impl MigrationLock {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(()),
        }
    }
}
