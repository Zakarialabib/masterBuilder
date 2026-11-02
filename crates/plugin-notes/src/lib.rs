//! Gate 3 pilot plugin crate — the `notes` module extracted from the host
//! into `crates/plugin-notes/` per docs/specs/11-plugin-architecture-evolution.md.
//!
//! Depends ONLY on `master-modules` (no Tauri). The host registers
//! [`NotesModule`] behind the `plugin-notes` Cargo feature in
//! `src-tauri/Cargo.toml` (default ON). Copy this crate to scaffold new
//! plugins — see docs/DEVELOPER-GUIDE.md "Scaffolding a new plugin crate".

use master_modules::model::{ColumnSpec, TableSpec};
use master_modules::module::{Module, ModuleContext, ModuleRequest};
use master_modules::HealthStatus;

/// The module id — must match `module-manifests/notes.json` `id`.
pub const MODULE_ID: &str = "notes";

fn col(name: &str, sql_type: &str) -> ColumnSpec {
    ColumnSpec {
        name: name.into(),
        sql_type: sql_type.into(),
        nullable: false,
        primary_key: false,
        unique: false,
    }
}

/// Notes module — provisions its `notes` table via the capability bus, seeds
/// a welcome row, and announces `notes.ready`. Same code runs embedded or
/// sidecar; the host decides via the manifest `mode`.
#[derive(Debug, Default)]
pub struct NotesModule;

impl NotesModule {
    pub fn new() -> Self {
        Self
    }
}

impl Module for NotesModule {
    fn id(&self) -> &str {
        MODULE_ID
    }

    /// Provision/verify the `notes` table. The registry does NOT provision
    /// tables from the manifest (manifest `tables` are declarative metadata);
    /// modules own their schema via `ModuleRequest::ProvisionSchema`
    /// (idempotent, `drop_if_exists: false`).
    fn init(&self, ctx: &ModuleContext) -> Result<(), String> {
        ctx.request(ModuleRequest::ProvisionSchema(TableSpec {
            name: "notes".into(),
            columns: vec![
                col("body", "TEXT"),
                col("created_at", "TEXT"),
                col("updated_at", "TEXT"),
            ],
            drop_if_exists: false,
        }))?;
        Ok(())
    }

    fn start(&self, ctx: &ModuleContext) -> Result<(), String> {
        // Seed a welcome note so the table is non-empty on first run.
        let now = chrono::Utc::now().to_rfc3339();
        let mut seed: std::collections::HashMap<String, serde_json::Value> =
            std::collections::HashMap::new();
        seed.insert(
            "body".into(),
            serde_json::json!("Welcome to Notes — a real module. Edit me, add more, delete me."),
        );
        seed.insert("created_at".into(), serde_json::json!(now));
        seed.insert("updated_at".into(), serde_json::json!(now));
        ctx.request(ModuleRequest::DbInsert {
            table: "notes".into(),
            values: seed,
        })?;
        ctx.request(ModuleRequest::Log {
            level: "info".into(),
            message: "notes schema provisioned + seeded (plugin-notes crate)".into(),
        })?;
        ctx.emit("notes.ready", serde_json::json!({ "module": MODULE_ID }));
        Ok(())
    }

    fn stop(&self, _ctx: &ModuleContext) -> Result<(), String> {
        Ok(())
    }

    fn health_check(&self, _ctx: &ModuleContext) -> HealthStatus {
        HealthStatus::Healthy
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn id_matches_manifest_convention() {
        let m = NotesModule::new();
        assert_eq!(m.id(), "notes");
        assert_eq!(m.id(), MODULE_ID);
    }

    #[test]
    fn trait_defaults_are_sane() {
        let m = NotesModule::new();
        // is_critical keeps the non-breaking default.
        assert!(!m.is_critical());
    }
}
