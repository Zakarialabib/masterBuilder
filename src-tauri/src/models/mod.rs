//! Phase P — Dynamic Model registry.
//!
//! Persists `ModelDef` JSON to a `models` table and turns a model into a live DB
//! table via `db::dynamic::create_table`. This is the backend half of the Model
//! abstraction: define once, get table + API + (via CrudBuilder) UI.

use crate::db::DbPool;
use crate::error::AppError;
use master_modules::model::ModelDef;
use rusqlite::OptionalExtension;

const INIT_SQL: &str = "
CREATE TABLE IF NOT EXISTS models (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    definition TEXT NOT NULL,
    updated_at TEXT NOT NULL
);";

pub struct ModelRegistry {
    pool: DbPool,
}

impl ModelRegistry {
    pub fn new(pool: DbPool) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(INIT_SQL);
        }
        Self { pool }
    }

    /// Validate + persist a model definition (idempotent on `id`).
    pub fn save(&self, def: &ModelDef) -> Result<(), AppError> {
        def.validate().map_err(AppError::InvalidInput)?;
        let json = serde_json::to_string(def).map_err(|e| AppError::Internal(e.to_string()))?;
        let conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute(
            "INSERT INTO models (id, label, definition, updated_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET label = ?2, definition = ?3, updated_at = ?4",
            rusqlite::params![def.id, def.label, json, chrono::Utc::now().to_rfc3339()],
        )
        .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }

    /// Create (or recreate) the backing table for a model from its field defs.
    pub fn ensure_table(&self, id: &str, drop_if_exists: bool) -> Result<(), AppError> {
        let def = self.get(id)?;
        let spec = def.to_table_spec(drop_if_exists);
        let req = crate::db::dynamic::CreateTableRequest {
            name: spec.name,
            columns: spec
                .columns
                .into_iter()
                .map(|c| crate::db::dynamic::ColumnDef {
                    name: c.name,
                    r#type: c.sql_type,
                    nullable: c.nullable,
                    primary_key: c.primary_key,
                    unique: c.unique,
                })
                .collect(),
            drop_if_exists: spec.drop_if_exists,
        };
        let mut conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        crate::db::dynamic::create_table(&mut conn, &req)
    }

    pub fn get(&self, id: &str) -> Result<ModelDef, AppError> {
        let conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        let row: Option<String> = conn
            .query_row(
                "SELECT definition FROM models WHERE id = ?1",
                [id],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .map_err(|e| AppError::Database(e.to_string()))?;
        let json = row.ok_or_else(|| AppError::NotFound(format!("model '{}' not found", id)))?;
        serde_json::from_str(&json).map_err(|e| AppError::Internal(e.to_string()))
    }

    pub fn list(&self) -> Result<Vec<ModelDef>, AppError> {
        let conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT definition FROM models ORDER BY label")
            .map_err(|e| AppError::Database(e.to_string()))?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| AppError::Database(e.to_string()))?;
        let mut out = Vec::new();
        for r in rows {
            let json = r.map_err(|e| AppError::Database(e.to_string()))?;
            out.push(serde_json::from_str(&json).map_err(|e| AppError::Internal(e.to_string()))?);
        }
        Ok(out)
    }

    pub fn delete(&self, id: &str) -> Result<(), AppError> {
        let conn = self.pool.get().map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute("DELETE FROM models WHERE id = ?1", [id])
            .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }
}
