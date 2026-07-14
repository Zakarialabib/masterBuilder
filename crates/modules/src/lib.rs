//! `master-modules` — the shared module SDK for the Master platform.
//!
//! This crate is the single source of truth for what a "module" is. Both the
//! host app (`src-tauri`) and every module depend on it, so moving a module
//! between Simple-Signage, smeMaster, and Master never requires touching the
//! module's manifest or trait code.
//!
//! It intentionally contains NO Tauri or app-specific imports — it is a plain
//! library so it compiles inside sidecar binaries and the host alike.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub use manifest::{KeyRing, ManifestSignature, dev_keyring, dev_signing_key, sign_manifest};
pub use module::{Capability, CapabilitySet, EventBus, EventHandler, Module, ModuleContext, ModuleRequest, ModuleResponse, ModuleTransport, SidecarTransport, Transition, next_state, topo_order};

pub mod assets;
pub mod manifest;
pub mod model;
pub mod module;
pub mod query;

/// Schema version of the module-manifest format. Bump when the JSON shape
/// changes in a breaking way; `Master` rejects manifests with an incompatible
/// `manifest_version`.
pub const MANIFEST_VERSION: u32 = 1;

/// Classification controls lifecycle defaults.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ModuleClassification {
    /// Always started at boot (db, logging, error, config, auth, system, ...).
    #[default]
    Infrastructure,
    /// Started on demand via a feature flag or explicit `ensure_active`.
    Optional,
    /// App-specific business modules (crm, signage, invoicing, ...).
    App,
}

/// Where a module runs. The same code, different execution context.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ModuleMode {
    /// Compiled into the host binary; direct dispatch, no IPC overhead.
    #[default]
    Embedded,
    /// Separate binary launched on demand; JSON-RPC over stdio/socket.
    Sidecar,
    /// Sidecar binary with its own Tauri window for testing/inspection.
    Standalone,
}

/// A declared configuration field exposed to the user (mirrors the existing
/// `module-manifests/*.json` `config_fields` shape).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigField {
    pub key: String,
    pub label: String,
    #[serde(rename = "type")]
    pub field_type: String, // string | number | boolean | select
    #[serde(default)]
    pub required: bool,
    #[serde(default)]
    pub secret: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<serde_json::Value>,
}

/// A table a module owns in the shared `modules.db`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleTable {
    pub name: String,
    #[serde(default)]
    pub shared: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}

/// A dependency on another module.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleDependency {
    pub module: String,
    pub reason: String,
    #[serde(default)]
    pub required: bool,
}

/// Declared event a module publishes/subscribes to.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleEvent {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default)]
    pub direction: EventDirection,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum EventDirection {
    #[default]
    Publishes,
    Subscribes,
    Both,
}

/// The on-disk module manifest (`module-manifests/<id>.json`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleManifest {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_manifest_version")]
    pub manifest_version: u32,
    #[serde(default = "default_version")]
    pub version: String,
    #[serde(default)]
    pub classification: ModuleClassification,
    #[serde(default)]
    pub dependencies: Vec<ModuleDependency>,
    #[serde(default)]
    pub tables: Vec<ModuleTable>,
    #[serde(default)]
    pub events: Vec<ModuleEvent>,
    #[serde(default)]
    pub config_fields: Vec<ConfigField>,
    #[serde(default)]
    pub always_active: bool,
    /// How the module runs. Embedded = in-process (default); Sidecar = separate
    /// binary launched on demand (see `SidecarTransport`).
    #[serde(default)]
    pub mode: ModuleMode,
    /// Phase Q: capability allowlist (deny-by-default). If a module needs DB
    /// writes, event emit, schema provision, etc., it must be declared here.
    /// The string `"*"` grants everything (infrastructure/core only).
    #[serde(default)]
    pub capabilities: Vec<Capability>,
    /// Phase Q: Ed25519 signature over the canonical manifest bytes. Absent or
    /// unverifiable → the host quarantines the module at scan time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signature: Option<ManifestSignature>,
}

fn default_manifest_version() -> u32 {
    MANIFEST_VERSION
}
fn default_version() -> String {
    "0.1.0".into()
}

impl ModuleManifest {
    /// Parse a manifest from JSON, validating the schema version.
    pub fn from_json(bytes: &[u8]) -> Result<Self, ModuleSdkError> {
        let m: ModuleManifest = serde_json::from_slice(bytes)
            .map_err(|e| ModuleSdkError::InvalidManifest(e.to_string()))?;
        if m.manifest_version > MANIFEST_VERSION {
            return Err(ModuleSdkError::UnsupportedVersion {
                got: m.manifest_version,
                max: MANIFEST_VERSION,
            });
        }
        Ok(m)
    }

    /// Canonical bytes used for signing/verifying: the manifest serialized with
    /// the `signature` field omitted (it is `skip_serializing_if = None`, so a
    /// `None` signature already drops it). Signing/verifying MUST use these
    /// exact bytes — not the on-disk file (which includes the signature), or
    /// the signature would never validate.
    pub fn canonical_json(&self) -> Vec<u8> {
        let mut m = self.clone();
        m.signature = None;
        serde_json::to_vec(&m).expect("manifest serializes")
    }
}

/// Lifecycle state — identical to the state machine in `modularized.md` §4.1.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ModuleStatus {
    Registered,
    Starting,
    Active,
    Stopping,
    Stopped,
    Failed,
}

/// Summary the frontend consumes (stable shape from day one).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub classification: ModuleClassification,
    pub status: ModuleStatus,
    /// Phase Q: declared capability allowlist (deny-by-default).
    #[serde(default)]
    pub capabilities: Vec<Capability>,
    /// Phase Q: whether the manifest carried a verifiable signature.
    #[serde(default)]
    pub signed: bool,
    /// Per-module configuration schema declared by the manifest. Surfaced to
    /// the UI so it can render module settings (read-only until a per-module
    /// config-value store + setter IPC lands).
    #[serde(default)]
    pub config_fields: Vec<ConfigField>,
}

/// Errors produced by this SDK.
#[derive(Debug, thiserror::Error)]
pub enum ModuleSdkError {
    #[error("invalid module manifest: {0}")]
    InvalidManifest(String),
    #[error("unsupported manifest version {got} (max supported {max})")]
    UnsupportedVersion { got: u32, max: u32 },
    #[error("module not registered: {0}")]
    NotRegistered(String),
    #[error("module subsystem inactive: {0}")]
    Inactive(String),
    #[error("module not found: {0}")]
    NotFound(String),
}

/// Convenience: merge config values over manifest defaults.
pub fn resolve_config(
    fields: &[ConfigField],
    user: &HashMap<String, serde_json::Value>,
) -> HashMap<String, serde_json::Value> {
    let mut out = HashMap::new();
    for f in fields {
        if let Some(v) = user.get(&f.key) {
            out.insert(f.key.clone(), v.clone());
        } else if let Some(d) = &f.default {
            out.insert(f.key.clone(), d.clone());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capability_parses_snake_case_with_aliases() {
        // Catalog/source manifests (and external modules) author capabilities in
        // snake_case; the enum canonical form is snake_case too, but aliases guard
        // against minor variant drift (e.g. kebab-case, `*`).
        let m: ModuleManifest = serde_json::from_str(
            r#"{"id":"x","name":"X","capabilities":["db_read","db_write","schema_provision","emit","*"]}"#,
        )
        .expect("snake_case capabilities must parse");
        assert_eq!(m.capabilities.len(), 5);
        assert!(m.capabilities.contains(&Capability::DbRead));
        assert!(m.capabilities.contains(&Capability::DbWrite));
        assert!(m.capabilities.contains(&Capability::SchemaProvision));
        assert!(m.capabilities.contains(&Capability::Emit));
        assert!(m.capabilities.contains(&Capability::All));

        // Kebab-case / alias forms also parse (defensive import tolerance).
        let m2: ModuleManifest = serde_json::from_str(
            r#"{"id":"y","name":"Y","capabilities":["db-read","config-read"]}"#,
        )
        .expect("kebab-case aliases must parse");
        assert!(m2.capabilities.contains(&Capability::DbRead));
        assert!(m2.capabilities.contains(&Capability::ConfigRead));
    }

    #[test]
    fn catalog_manifest_with_extra_fields_round_trips() {
        // Source catalog files carry extra keys (feature_flags, tool_types,
        // manifest_version) that are not part of ModuleManifest. They must be
        // tolerated (no deny_unknown_fields) so catalog install/import works.
        let json = r#"{
            "id": "demo_notes",
            "name": "Demo Notes",
            "description": "notes module",
            "manifest_version": 1,
            "version": "0.1.0",
            "classification": "optional",
            "feature_flags": [],
            "tool_types": ["demo"],
            "dependencies": [{"module":"db","reason":"x","required":true}],
            "tables": [{"name":"notes","description":"n","shared":false}],
            "events": [],
            "config_fields": [{"key":"api_key","label":"Key","type":"secret","required":false,"secret":true}],
            "capabilities": ["db_read","db_write"]
        }"#;
        let m = ModuleManifest::from_json(json.as_bytes()).expect("catalog manifest parses");
        assert_eq!(m.id, "demo_notes");
        assert_eq!(m.capabilities, vec![Capability::DbRead, Capability::DbWrite]);
        assert_eq!(m.config_fields.len(), 1);
    }
}
