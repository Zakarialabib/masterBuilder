//! SQLite connection pool with WAL + migration runner (mirrors `database.json`).

pub mod dynamic;

pub use dynamic::{
    ColumnDef, ColumnMeta, CreateTableRequest, TableInfo, add_column, add_foreign_key, add_index,
    create_table, delete_row, describe_table, drop_column, drop_table, import_file, insert_row,
    list_tables, query, select_rows, update_row, validate_identifier,
};
pub use master_modules::query::{Filter, QueryRequest, QueryResult};

use crate::error::AppError;
use parking_lot::Mutex;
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

/// Bundled migrations (compiled in via `include_str!`) so a release
/// build never depends on CWD-relative `.sql` files.
pub const BUNDLED_MIGRATIONS: &[&str] = &[
    include_str!("migrations/0001_init.sql"),
    include_str!("migrations/0002_blocks.sql"),
];

/// Minimal migration runner. Applies either a directory of `*.sql` (dev) or
/// an in-memory slice (release). Each migration runs in its own transaction
/// and is recorded in `schema_migrations`; errors are propagated (not swallowed).
pub fn run_migrations(pool: &DbPool, migrations: &[&str]) -> Result<(), AppError> {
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

    for (i, sql) in migrations.iter().enumerate() {
        let version = (i as u32) + 1;
        if versions.contains(&version) {
            continue;
        }
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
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
#[allow(dead_code)]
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

/// Conn-based safe executor for ad-hoc SQL (used by file import / `.sql`). Each
/// non-empty statement runs in its own transaction and errors are propagated.
/// No `schema_migrations` bookkeeping — the input is an unversioned user file.
pub fn run_migrations_raw(conn: &mut DbConn, statements: &[&str]) -> Result<(), AppError> {
    for sql in statements {
        let sql = sql.trim();
        if sql.is_empty() {
            continue;
        }
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.commit()?;
    }
    Ok(())
}
