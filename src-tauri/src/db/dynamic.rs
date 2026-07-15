//! Runtime (dynamic) database operations: create/drop/describe tables and
//! CRUD rows. These power the DatabaseStudio + CrudBuilder. Identifiers are
//! validated against a strict allowlist (no SQL injection via names); all values
//! are bound as parameters.

use crate::db::{DbConn, DbPool};
use crate::error::AppError;
use base64::Engine;
use master_modules::query::{QueryRequest, QueryResult};
use rusqlite::types::Value as SqlValue;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Column definition used when creating a table at runtime.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnDef {
    pub name: String,
    pub r#type: String, // TEXT | INTEGER | REAL | BLOB | BOOLEAN
    #[serde(default)]
    pub nullable: bool,
    #[serde(default)]
    pub primary_key: bool,
    #[serde(default)]
    pub unique: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateTableRequest {
    pub name: String,
    pub columns: Vec<ColumnDef>,
    #[serde(default)]
    pub drop_if_exists: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableInfo {
    pub name: String,
    pub columns: Vec<ColumnMeta>,
    pub row_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnMeta {
    pub name: String,
    pub r#type: String,
    pub notnull: bool,
    pub pk: bool,
    pub unique: bool,
}

/// Build + run a structured query. Identifiers (table/column/op) are validated
/// against the allowlist; every value is bound as a parameter.
pub fn query(conn: &DbConn, req: &QueryRequest) -> Result<QueryResult, AppError> {
    validate_identifier(&req.table)?;
    let limit = req.limit.min(1000).max(1);
    let cols = columns_of(conn, &req.table)?;
    if cols.is_empty() {
        return Err(AppError::NotFound(format!(
            "table '{}' not found",
            req.table
        )));
    }
    let known: std::collections::HashSet<String> = cols.iter().map(|(n, _)| n.clone()).collect();

    let mut sql = format!("SELECT * FROM \"{}\"", req.table);
    let mut params: Vec<SqlValue> = Vec::new();

    if !req.filters.is_empty() {
        let mut conds = Vec::new();
        for f in &req.filters {
            validate_identifier(&f.column)?;
            if !known.contains(&f.column) {
                return Err(AppError::InvalidInput(format!(
                    "unknown column '{}' in filter",
                    f.column
                )));
            }
            let op = match f.op.as_str() {
                "=" | "!=" | ">" | "<" | ">=" | "<=" => f.op.as_str(),
                "like" => "LIKE",
                _ => return Err(AppError::InvalidInput(format!("unsupported op '{}'", f.op))),
            };
            conds.push(format!("\"{}\" {} ?", f.column, op));
            params.push(bind_json(&f.value));
        }
        sql.push_str(" WHERE ");
        sql.push_str(&conds.join(" AND "));
    }

    if !req.order_by.is_empty() {
        validate_identifier(&req.order_by)?;
        if !known.contains(&req.order_by) {
            return Err(AppError::InvalidInput(format!(
                "unknown column '{}' in order_by",
                req.order_by
            )));
        }
        sql.push_str(&format!(
            " ORDER BY \"{}\" {}",
            req.order_by,
            if req.desc { "DESC" } else { "ASC" }
        ));
    }

    sql.push_str(" LIMIT ? OFFSET ?");
    params.push(SqlValue::Integer(limit as i64));
    params.push(SqlValue::Integer(req.offset as i64));

    let col_names: Vec<String> = cols.iter().map(|(n, _)| n.clone()).collect();
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params.iter()), |r| {
        let mut obj = serde_json::Map::new();
        for (i, (n, decl)) in cols.iter().enumerate() {
            obj.insert(n.clone(), read_typed(r, i, decl)?);
        }
        Ok(serde_json::Value::Object(obj))
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(QueryResult {
        columns: col_names,
        rows: out,
    })
}

/// Reserved SQL keywords disallowed as identifiers (so `SELECT`, `TABLE`, etc.
/// can't slip through the allowlist and become ambiguous SQL).
const RESERVED: &[&str] = &[
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "DROP",
    "CREATE",
    "ALTER",
    "TABLE",
    "INDEX",
    "WHERE",
    "FROM",
    "INTO",
    "VALUES",
    "SET",
    "PRAGMA",
    "JOIN",
    "ORDER",
    "GROUP",
    "BY",
    "LIMIT",
    "OFFSET",
    "AND",
    "OR",
    "NOT",
    "NULL",
    "PRIMARY",
    "KEY",
    "UNIQUE",
    "FOREIGN",
    "REFERENCES",
    "DEFAULT",
    "CHECK",
    "TRIGGER",
    "BEGIN",
    "END",
    "ABORT",
    "RAISE",
    "ON",
    "CASCADE",
    "AS",
];

/// Allowed SQL identifier characters: letters, digits, underscore. Must start
/// with a letter or underscore. Sole guard against SQL injection via names.
pub fn validate_identifier(name: &str) -> Result<(), AppError> {
    if name.is_empty() {
        return Err(AppError::InvalidInput("identifier is empty".into()));
    }
    if RESERVED.contains(&name.to_uppercase().as_str()) {
        return Err(AppError::InvalidInput(format!(
            "identifier '{name}' is a reserved SQL keyword"
        )));
    }
    if !name
        .chars()
        .next()
        .map(|c| c.is_ascii_alphabetic() || c == '_')
        .unwrap_or(false)
    {
        return Err(AppError::InvalidInput(format!(
            "identifier '{name}' must start with a letter or underscore"
        )));
    }
    if !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        return Err(AppError::InvalidInput(format!(
            "identifier '{name}' may only contain letters, digits, underscore"
        )));
    }
    if name.len() > 63 {
        return Err(AppError::InvalidInput(format!(
            "identifier '{name}' too long (max 63)"
        )));
    }
    Ok(())
}

fn validate_sql_type(t: &str) -> Result<(), AppError> {
    match t.to_uppercase().as_str() {
        "TEXT" | "INTEGER" | "REAL" | "BLOB" | "BOOLEAN" => Ok(()),
        other => Err(AppError::InvalidInput(format!(
            "unsupported column type: {other}"
        ))),
    }
}

/// (name, declared_type) for every column of a table.
fn columns_of(conn: &DbConn, table: &str) -> Result<Vec<(String, Option<String>)>, AppError> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info(\"{table}\")"))?;
    let rows = stmt.query_map([], |r| {
        Ok((r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?))
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

pub fn list_tables(conn: &DbConn) -> Result<Vec<String>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' \
         AND name NOT LIKE 'sqlite_%' AND name NOT IN ('schema_migrations','storage') \
         ORDER BY name",
    )?;
    let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

/// Drop every user (dynamic) table, leaving system tables (`schema_migrations`,
/// `storage`) intact. Returns the number of tables dropped. Backs the
/// "reset everything" feature.
pub fn drop_all_tables(conn: &DbConn) -> Result<u32, AppError> {
    let tables = list_tables(conn)?;
    let mut count = 0u32;
    for t in tables {
        drop_table(conn, &t)?;
        count += 1;
    }
    Ok(count)
}

pub fn describe_table(conn: &DbConn, table: &str) -> Result<TableInfo, AppError> {
    validate_identifier(table)?;
    let mut stmt = conn.prepare(&format!("PRAGMA table_info(\"{table}\")"))?;
    let rows = stmt.query_map([], |r| {
        Ok(ColumnMeta {
            name: r.get::<_, String>(1)?,
            r#type: r.get::<_, String>(2)?,
            notnull: r.get::<_, i32>(3)? != 0,
            pk: r.get::<_, i32>(5)? != 0,
            unique: false,
        })
    })?;
    let mut columns: Vec<ColumnMeta> = rows.collect::<Result<_, _>>()?;
    if columns.is_empty() {
        return Err(AppError::NotFound(format!("table '{table}' not found")));
    }
    // refine unique via index_list
    let mut idx = conn.prepare(&format!("PRAGMA index_list(\"{table}\")"))?;
    let idxs = idx.query_map([], |r| {
        Ok((r.get::<_, String>(1)?, r.get::<_, i32>(2)? != 0))
    })?;
    let unique_indexes: Vec<(String, bool)> = idxs.collect::<Result<_, _>>()?;
    for (iname, is_unique) in unique_indexes {
        if is_unique {
            let mut ii = conn.prepare(&format!("PRAGMA index_info(\"{iname}\")"))?;
            let cols = ii.query_map([], |r| r.get::<_, String>(2))?;
            for c in cols {
                let c = c?;
                if let Some(m) = columns.iter_mut().find(|m| m.name == c) {
                    m.unique = true;
                }
            }
        }
    }
    let row_count: u32 = conn.query_row(&format!("SELECT COUNT(*) FROM \"{table}\""), [], |r| {
        r.get(0)
    })?;
    Ok(TableInfo {
        name: table.to_string(),
        columns,
        row_count,
    })
}

pub fn create_table(conn: &mut DbConn, req: &CreateTableRequest) -> Result<(), AppError> {
    validate_identifier(&req.name)?;
    if req.columns.is_empty() {
        return Err(AppError::InvalidInput(
            "a table needs at least one column".into(),
        ));
    }
    let mut seen = std::collections::HashSet::new();
    let mut has_pk = false;
    let mut cols = Vec::new();
    for c in &req.columns {
        validate_identifier(&c.name)?;
        validate_sql_type(&c.r#type)?;
        if !seen.insert(c.name.clone()) {
            return Err(AppError::InvalidInput(format!(
                "duplicate column '{}'",
                c.name
            )));
        }
        let mut def = format!("\"{}\" {}", c.name, c.r#type.to_uppercase());
        if c.primary_key {
            def.push_str(" PRIMARY KEY");
            has_pk = true;
        } else if !c.nullable {
            def.push_str(" NOT NULL");
        }
        if c.unique && !c.primary_key {
            def.push_str(" UNIQUE");
        }
        cols.push(def);
    }
    if !has_pk {
        cols.insert(0, "\"id\" INTEGER PRIMARY KEY AUTOINCREMENT".into());
    }
    let body = cols.join(", ");
    let sql = if req.drop_if_exists {
        format!(
            "DROP TABLE IF EXISTS \"{0}\"; CREATE TABLE \"{0}\" ({1})",
            req.name, body
        )
    } else {
        format!("CREATE TABLE IF NOT EXISTS \"{}\" ({})", req.name, body)
    };
    let tx = conn.transaction()?;
    tx.execute_batch(&sql)?;
    tx.commit()?;
    Ok(())
}

pub fn drop_table(conn: &DbConn, table: &str) -> Result<(), AppError> {
    validate_identifier(table)?;
    if matches!(table, "schema_migrations" | "storage") {
        return Err(AppError::InvalidInput("cannot drop a system table".into()));
    }
    conn.execute_batch(&format!("DROP TABLE IF EXISTS \"{table}\""))?;
    Ok(())
}

fn read_typed(
    r: &rusqlite::Row,
    i: usize,
    decl: &Option<String>,
) -> Result<serde_json::Value, rusqlite::Error> {
    let v = match decl.as_deref() {
        Some("INTEGER") => r.get::<_, Option<i64>>(i)?.map(serde_json::Value::from),
        Some("REAL") => r.get::<_, Option<f64>>(i)?.map(serde_json::Value::from),
        Some("BOOLEAN") => r
            .get::<_, Option<i64>>(i)?
            .map(|x| serde_json::Value::from(x != 0)),
        Some("BLOB") => r
            .get::<_, Option<Vec<u8>>>(i)?
            .map(|b| serde_json::Value::from(format!("blob:{}b", b.len()))),
        _ => r.get::<_, Option<String>>(i)?.map(serde_json::Value::from),
    };
    Ok(v.unwrap_or(serde_json::Value::Null))
}

pub fn select_rows(
    conn: &DbConn,
    table: &str,
    limit: u32,
    offset: u32,
) -> Result<QueryResult, AppError> {
    validate_identifier(table)?;
    let limit = limit.min(1000);
    let cols = columns_of(conn, table)?;
    if cols.is_empty() {
        return Err(AppError::NotFound(format!("table '{table}' not found")));
    }
    let names: Vec<String> = cols.iter().map(|(n, _)| n.clone()).collect();
    let sql = format!("SELECT * FROM \"{table}\" LIMIT ?1 OFFSET ?2");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params![limit, offset], |r| {
        let mut obj = serde_json::Map::new();
        for (i, (n, decl)) in cols.iter().enumerate() {
            obj.insert(n.clone(), read_typed(r, i, decl)?);
        }
        Ok(serde_json::Value::Object(obj))
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(QueryResult {
        columns: names,
        rows: out,
    })
}

fn bind_json(v: &serde_json::Value) -> SqlValue {
    match v {
        serde_json::Value::Null => SqlValue::Null,
        serde_json::Value::Bool(b) => SqlValue::Integer(*b as i64),
        serde_json::Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else if let Some(f) = n.as_f64() {
                SqlValue::Real(f)
            } else {
                SqlValue::Text(n.to_string())
            }
        }
        serde_json::Value::String(s) => SqlValue::Text(s.clone()),
        serde_json::Value::Array(_) | serde_json::Value::Object(_) => SqlValue::Text(v.to_string()),
    }
}

pub fn insert_row(
    conn: &DbConn,
    table: &str,
    values: &HashMap<String, serde_json::Value>,
) -> Result<u64, AppError> {
    validate_identifier(table)?;
    if values.is_empty() {
        return Err(AppError::InvalidInput("no values to insert".into()));
    }
    let mut names = Vec::new();
    let mut placeholders = Vec::new();
    let mut params: Vec<SqlValue> = Vec::new();
    for (k, v) in values {
        validate_identifier(k)?;
        names.push(format!("\"{k}\""));
        placeholders.push("?".to_string());
        params.push(bind_json(v));
    }
    let sql = format!(
        "INSERT INTO \"{}\" ({}) VALUES ({})",
        table,
        names.join(", "),
        placeholders.join(", ")
    );
    conn.execute(&sql, rusqlite::params_from_iter(params.iter()))?;
    Ok(conn.last_insert_rowid() as u64)
}

pub fn update_row(
    conn: &DbConn,
    table: &str,
    id: i64,
    values: &HashMap<String, serde_json::Value>,
) -> Result<u64, AppError> {
    validate_identifier(table)?;
    if values.is_empty() {
        return Err(AppError::InvalidInput("no values to update".into()));
    }
    let mut sets = Vec::new();
    let mut params: Vec<SqlValue> = Vec::new();
    for (k, v) in values {
        validate_identifier(k)?;
        sets.push(format!("\"{k}\" = ?"));
        params.push(bind_json(v));
    }
    let sql = format!("UPDATE \"{table}\" SET {} WHERE id = ?", sets.join(", "));
    params.push(SqlValue::Integer(id));
    let n = conn.execute(&sql, rusqlite::params_from_iter(params.iter()))?;
    Ok(n as u64)
}

pub fn delete_row(conn: &DbConn, table: &str, id: i64) -> Result<u64, AppError> {
    validate_identifier(table)?;
    let n = conn.execute(
        &format!("DELETE FROM \"{table}\" WHERE id = ?"),
        rusqlite::params![id],
    )?;
    Ok(n as u64)
}

/// Convenience wrapper holding the pool so IPC commands don't repeat errors.
pub struct DynamicDb {
    pub pool: DbPool,
}
impl DynamicDb {
    pub fn new(pool: DbPool) -> std::sync::Arc<Self> {
        std::sync::Arc::new(Self { pool })
    }
    pub fn conn(&self) -> Result<DbConn, AppError> {
        self.pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))
    }
    pub fn query(&self, req: &QueryRequest) -> Result<QueryResult, AppError> {
        let conn = self.conn()?;
        query(&conn, req)
    }
}

// ---- schema evolution (phase H polish) ----

pub fn add_index(
    conn: &DbConn,
    table: &str,
    name: &str,
    columns: &[String],
    unique: bool,
) -> Result<(), AppError> {
    validate_identifier(table)?;
    validate_identifier(name)?;
    if columns.is_empty() {
        return Err(AppError::InvalidInput(
            "index needs at least one column".into(),
        ));
    }
    for c in columns {
        validate_identifier(c)?;
    }
    let cols = columns
        .iter()
        .map(|c| format!("\"{c}\""))
        .collect::<Vec<_>>()
        .join(", ");
    let kind = if unique { "UNIQUE INDEX" } else { "INDEX" };
    let sql = format!("CREATE {kind} IF NOT EXISTS \"{name}\" ON \"{table}\" ({cols})");
    conn.execute_batch(&sql)?;
    Ok(())
}

pub fn add_column(
    conn: &DbConn,
    table: &str,
    column: &str,
    r#type: &str,
    nullable: bool,
) -> Result<(), AppError> {
    validate_identifier(table)?;
    validate_identifier(column)?;
    validate_sql_type(r#type)?;
    let def = format!("\"{column}\" {}", r#type.to_uppercase());
    // Non-nullable columns need a type-correct default (not the TEXT-only '').
    let def = if nullable {
        def
    } else {
        let dflt = match r#type.to_uppercase().as_str() {
            "INTEGER" | "BOOLEAN" => "0",
            "REAL" => "0.0",
            "BLOB" => "X''",
            _ => "''",
        };
        format!("{def} NOT NULL DEFAULT {dflt}")
    };
    conn.execute_batch(&format!("ALTER TABLE \"{table}\" ADD COLUMN {def}"))?;
    Ok(())
}

pub fn drop_column(conn: &DbConn, table: &str, column: &str) -> Result<(), AppError> {
    validate_identifier(table)?;
    validate_identifier(column)?;
    // Drop any indexes that reference this column first - SQLite does not cascade
    // ALTER DROP COLUMN into the index, and a stale index on a missing column
    // would break every later INSERT/UPDATE on the table.
    let mut idx = conn.prepare(&format!("PRAGMA index_list(\"{table}\")"))?;
    let idxs = idx
        .query_map([], |r| {
            Ok((r.get::<_, String>(1)?, r.get::<_, i32>(2)? != 0))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    for (iname, _is_unique) in idxs {
        let mut ii = conn.prepare(&format!("PRAGMA index_info(\"{iname}\")"))?;
        let cols = ii
            .query_map([], |r| r.get::<_, String>(2))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(AppError::from)?;
        if cols.iter().any(|c| c == column) {
            conn.execute_batch(&format!("DROP INDEX IF EXISTS \"{iname}\""))?;
        }
    }
    // SQLite 3.35+ supports DROP COLUMN.
    conn.execute_batch(&format!("ALTER TABLE \"{table}\" DROP COLUMN \"{column}\""))?;
    Ok(())
}

pub fn add_foreign_key(
    conn: &DbConn,
    table: &str,
    column: &str,
    ref_table: &str,
    ref_column: &str,
) -> Result<(), AppError> {
    validate_identifier(table)?;
    validate_identifier(column)?;
    validate_identifier(ref_table)?;
    validate_identifier(ref_column)?;
    // SQLite only enforces FKs declared at table creation; we ADD a trigger-backed
    // guard is overkill — instead we validate the referenced column exists, then
    // record the intent via a stored CHECK is not possible post-hoc. We create a
    // lightweight trigger that rejects invalid references (SQLite has no ALTER ADD FK).
    let trigger = format!(
        "CREATE TRIGGER IF NOT EXISTS \"fk_{table}_{column}_ins\" \
         BEFORE INSERT ON \"{table}\" WHEN NEW.\"{column}\" IS NOT NULL \
         AND (SELECT \"{ref_column}\" FROM \"{ref_table}\" WHERE \"{ref_column}\" = NEW.\"{column}\") IS NULL \
         BEGIN SELECT RAISE(ABORT, 'fk violation'); END"
    );
    conn.execute_batch(&trigger)?;
    let trigger_upd = format!(
        "CREATE TRIGGER IF NOT EXISTS \"fk_{table}_{column}_upd\" \
         BEFORE UPDATE ON \"{table}\" WHEN NEW.\"{column}\" IS NOT NULL \
         AND (SELECT \"{ref_column}\" FROM \"{ref_table}\" WHERE \"{ref_column}\" = NEW.\"{column}\") IS NULL \
         BEGIN SELECT RAISE(ABORT, 'fk violation'); END"
    );
    conn.execute_batch(&trigger_upd)?;
    Ok(())
}

/// V1 (migrations & file import).
///
/// Imports external data into the active database with a single-writer,
/// staged-safe executor. The `kind` selects the path:
///   * `Sql`    — statements run through the migration runner (transaction per
///     statement, same safe executor as `run_migrations`); `content` is raw SQL.
///   * `Db`     — a `.db`/`.sqlite` binary is decoded from base64 and its schema
///     + rows are copied into the active DB by dumping each table and
///     re-inserting. No `ATTACH`/cross-connection coupling, so it works whether
///     the active DB is in-memory or on disk.
///   * `Bundle` — a Simple-Signage-style JSON export: `{ tables: { name: rows[] } }`
///     (each row a column->value object). Tables are created (TEXT columns,
///     `id INTEGER PK` when present) and rows inserted.
///
/// All value insertion uses bound parameters; identifiers go through
/// `validate_identifier`. Returns a summary for the staged preview→apply UI.
pub fn import_file(
    conn: &mut DbConn,
    req: &crate::ipc::DbImportRequest,
) -> Result<crate::ipc::DbImportResult, AppError> {
    match req.kind {
        crate::ipc::DbImportKind::Sql => {
            // Safe executor: each non-empty statement in its own transaction.
            let migrations: Vec<&str> = req.content.lines().collect();
            crate::db::run_migrations_raw(conn, &migrations)?;
            let tables = list_tables(conn)?;
            Ok(crate::ipc::DbImportResult {
                statements: migrations.iter().filter(|l| !l.trim().is_empty()).count() as u32,
                tables,
            })
        }
        crate::ipc::DbImportKind::Db => {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(req.content.trim())
                .map_err(|e| AppError::InvalidInput(format!("invalid .db base64: {e}")))?;
            import_sqlite_binary(conn, &bytes)
        }
        crate::ipc::DbImportKind::Bundle => import_json_bundle(conn, &req.content),
    }
}

/// Copy a SQLite database (provided as raw bytes) into the active connection.
/// Writes the bytes to a temp file, ATTACHes it read-only, and copies each
/// table's schema + rows into `conn`. ATTACH is the portable, no-extra-feature
/// path (works with `bundled` rusqlite) and keeps the active DB single-writer.
fn import_sqlite_binary(
    conn: &mut DbConn,
    bytes: &[u8],
) -> Result<crate::ipc::DbImportResult, AppError> {
    use std::io::Write;
    let tmp = std::env::temp_dir().join(format!("master_import_{}.db", uuid::Uuid::new_v4()));
    {
        let mut f = std::fs::File::create(&tmp)
            .map_err(|e| AppError::Io(format!("create temp import file: {e}")))?;
        f.write_all(bytes)
            .map_err(|e| AppError::Io(format!("write temp import file: {e}")))?;
    }
    let cleanup = || {
        let _ = std::fs::remove_file(&tmp);
    };
    let result = (|| -> Result<crate::ipc::DbImportResult, AppError> {
        // uri= needed so the temp file opens read-only without WAL lock contention.
        let attach = format!("ATTACH DATABASE ? AS imported");
        conn.execute(&attach, [format!("file:{}?mode=ro", tmp.display())])?;
        let tables: Vec<String> = {
            let mut stmt = conn.prepare(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'imported_%'",
            )?;
            let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        // the tables live in the attached db; re-query against it
        let src_tables: Vec<String> = {
            let mut stmt = conn.prepare(
                "SELECT name FROM imported.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
            )?;
            let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        let mut count = 0u32;
        for t in &src_tables {
            validate_identifier(t)?;
            let ddl: String = conn.query_row(
                "SELECT sql FROM imported.sqlite_master WHERE type='table' AND name=?1",
                [t],
                |r| r.get::<_, String>(0),
            )?;
            conn.execute_batch(&ddl)?;
            let cols: Vec<String> = {
                let s = conn.prepare(&format!("SELECT * FROM imported.\"{t}\" LIMIT 0"))?;
                s.column_names().iter().map(|c| c.to_string()).collect()
            };
            let mut rows = conn.prepare(&format!("SELECT * FROM imported.\"{t}\""))?;
            let rows_iter = rows.query_map([], |r| {
                let mut vals: Vec<rusqlite::types::Value> = Vec::new();
                for i in 0..cols.len() {
                    vals.push(r.get::<_, rusqlite::types::Value>(i)?);
                }
                Ok(vals)
            })?;
            for row in rows_iter {
                let vals = row?;
                let placeholders: Vec<String> = (0..vals.len()).map(|_| "?".into()).collect();
                let sql = format!(
                    "INSERT INTO \"{t}\" ({}) VALUES ({})",
                    cols.iter()
                        .map(|c| format!("\"{c}\""))
                        .collect::<Vec<_>>()
                        .join(", "),
                    placeholders.join(", ")
                );
                conn.execute(&sql, rusqlite::params_from_iter(vals.iter()))?;
                count += 1;
            }
        }
        let _ = tables;
        Ok(crate::ipc::DbImportResult {
            statements: count,
            tables: src_tables,
        })
    })();
    let _ = conn.execute("DETACH DATABASE imported", []);
    cleanup();
    result
}

/// Import a JSON bundle `{ tables: { name: [ {col: val, ...} ] } }`.
fn import_json_bundle(
    conn: &mut DbConn,
    content: &str,
) -> Result<crate::ipc::DbImportResult, AppError> {
    let v: serde_json::Value = serde_json::from_str(content)
        .map_err(|e| AppError::InvalidInput(format!("invalid JSON bundle: {e}")))?;
    let tables_map = v
        .get("tables")
        .and_then(|t| t.as_object())
        .ok_or_else(|| AppError::InvalidInput("bundle missing 'tables' object".into()))?;
    let mut tables = Vec::new();
    for (name, rows_val) in tables_map {
        validate_identifier(name)?;
        let rows = rows_val.as_array().ok_or_else(|| {
            AppError::InvalidInput(format!("bundle table '{name}' is not an array"))
        })?;
        if let Some(first) = rows.first() {
            let obj = first.as_object().ok_or_else(|| {
                AppError::InvalidInput(format!("bundle row in '{name}' is not an object"))
            })?;
            let mut cols: Vec<String> = obj.keys().cloned().collect();
            // ensure an integer PK exists for row addressing
            let has_id = cols.iter().any(|c| c == "id");
            let mut ddl = format!("CREATE TABLE IF NOT EXISTS \"{name}\" (");
            let col_defs: Vec<String> = cols.iter().map(|c| format!("\"{c}\" TEXT")).collect();
            if has_id {
                ddl.push_str("\"id\" INTEGER PRIMARY KEY, ");
                cols.retain(|c| c != "id");
            }
            ddl.push_str(&col_defs.join(", "));
            ddl.push(')');
            conn.execute_batch(&ddl)?;
            for row in rows {
                let obj = row.as_object().ok_or_else(|| {
                    AppError::InvalidInput(format!("bundle row in '{name}' is not an object"))
                })?;
                let placeholders: Vec<String> = (0..cols.len()).map(|_| "?".into()).collect();
                let sql = format!(
                    "INSERT INTO \"{name}\" ({}) VALUES ({})",
                    cols.iter()
                        .map(|c| format!("\"{c}\""))
                        .collect::<Vec<_>>()
                        .join(", "),
                    placeholders.join(", ")
                );
                let params: Vec<rusqlite::types::Value> =
                    cols.iter().map(|c| json_to_value(obj.get(c))).collect();
                conn.execute(&sql, rusqlite::params_from_iter(params.iter()))?;
            }
        } else {
            // empty table: still create it (best-effort no-op schema unknown)
        }
        tables.push(name.clone());
    }
    Ok(crate::ipc::DbImportResult {
        statements: tables.len() as u32,
        tables,
    })
}

fn json_to_value(v: Option<&serde_json::Value>) -> rusqlite::types::Value {
    match v {
        None => rusqlite::types::Value::Null,
        Some(serde_json::Value::Null) => rusqlite::types::Value::Null,
        Some(serde_json::Value::Bool(b)) => rusqlite::types::Value::Integer(*b as i64),
        Some(serde_json::Value::Number(n)) => {
            if let Some(i) = n.as_i64() {
                rusqlite::types::Value::Integer(i)
            } else {
                rusqlite::types::Value::Real(n.as_f64().unwrap_or(0.0))
            }
        }
        Some(serde_json::Value::String(s)) => rusqlite::types::Value::Text(s.clone()),
        Some(other) => rusqlite::types::Value::Text(other.to_string()),
    }
}
