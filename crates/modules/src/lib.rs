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

pub use manifest::{dev_keyring, dev_signing_key, sign_manifest, KeyRing, ManifestSignature};
pub use module::{
    next_state, topo_order, Capability, CapabilitySet, EventBus, EventHandler, Module,
    ModuleContext, ModuleRequest, ModuleResponse, ModuleTransport, SidecarTransport, Transition,
    SIDECAR_PROTOCOL_VERSION,
};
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

/// Gate 4 (spec 11): where a plugin's code executes. Superset of `ModuleMode`
/// — adds the WASM and frontend-only architectures planned for later gates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginArchitecture {
    /// Compiled into the host binary (default; maps from `ModuleMode::Embedded`
    /// and `ModuleMode::Standalone`).
    Embedded,
    /// Separate binary speaking the JSON-lines sidecar protocol.
    Sidecar,
    /// WASM component sandbox (Gate 6, not yet hosted).
    Wasm,
    /// Frontend-only bundle, no backend code (Gate 7).
    Frontend,
}

/// Gate 4 (spec 11): explicit emitted/consumed event names. Additive — the
/// legacy `events: Vec<ModuleEvent>` field is untouched.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct EventsIo {
    #[serde(default)]
    pub emits: Vec<String>,
    #[serde(default)]
    pub consumes: Vec<String>,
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
    /// Gate 4: optional explicit architecture. When absent, defaults from
    /// `mode` via [`ModuleManifest::architecture`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub architecture: Option<PluginArchitecture>,
    /// Gate 4: optional explicit emitted/consumed event lists (JSON key
    /// `events_io`; the legacy `events` array is unchanged).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub events_io: Option<EventsIo>,
    /// Gate 4: sidecar/wasm protocol version the plugin speaks (see
    /// `SIDECAR_PROTOCOL_VERSION`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub protocol_version: Option<u32>,
    /// Loop 2 (manifest consolidation): feature flags a module gates on.
    /// Promoted from a silently-dropped dialect key present in Master's own
    /// manifests — see docs/modules/manifest-consolidation.md §a.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub feature_flags: Vec<String>,
    /// Loop 2: tool-type tags (same promotion as `feature_flags`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tool_types: Vec<String>,
    /// Loop 2: which app suites a module serves (e.g. ["signage","sme"]).
    /// Aligns with the `AppConfig.active_suite` concept (docs/ARCHITECTURE.md §5).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub suites: Vec<String>,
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

    /// Effective plugin architecture: the explicit `architecture` field when
    /// present, otherwise derived from the legacy `mode` (Embedded/Standalone
    /// → Embedded, Sidecar → Sidecar).
    pub fn architecture(&self) -> PluginArchitecture {
        self.architecture.unwrap_or(match self.mode {
            ModuleMode::Sidecar => PluginArchitecture::Sidecar,
            ModuleMode::Embedded | ModuleMode::Standalone => PluginArchitecture::Embedded,
        })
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

/// Runtime health of a module, reported by `Module::health_check`. Serialized
/// as an internally-tagged enum so the frontend gets a stable, discriminated
/// shape (`{ "status": "healthy" }`, `{ "status": "degraded", "message": ".." }`,
/// `{ "status": "unhealthy", "message": ".." }`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum HealthStatus {
    /// The module is fully operational.
    Healthy,
    /// The module is running but impaired; carries a human-readable reason.
    Degraded { message: String },
    /// The module is not operational; carries a human-readable reason.
    Unhealthy { message: String },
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
    /// Gate 4: effective plugin architecture (explicit field or derived from
    /// `mode`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub architecture: Option<PluginArchitecture>,
    /// Gate 4: declared protocol version, if any.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub protocol_version: Option<u32>,
    /// Loop 2: feature flags declared by the manifest (empty when none).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub feature_flags: Vec<String>,
    /// Loop 2: tool-type tags declared by the manifest.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tool_types: Vec<String>,
    /// Loop 2: app suites the module serves (e.g. ["signage","sme"]).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub suites: Vec<String>,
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
        assert_eq!(
            m.capabilities,
            vec![Capability::DbRead, Capability::DbWrite]
        );
        assert_eq!(m.config_fields.len(), 1);
    }

    #[test]
    fn old_manifest_without_gate4_fields_parses_and_defaults() {
        // Pre-Gate-4 manifest: no architecture / events_io / protocol_version.
        let m = ModuleManifest::from_json(br#"{"id":"legacy","name":"Legacy","mode":"sidecar"}"#)
            .expect("old manifest parses");
        assert!(m.architecture.is_none());
        assert!(m.events_io.is_none());
        assert!(m.protocol_version.is_none());
        // architecture() derives from mode.
        assert_eq!(m.architecture(), PluginArchitecture::Sidecar);

        let m2 = ModuleManifest::from_json(br#"{"id":"legacy2","name":"L2"}"#).unwrap();
        assert_eq!(m2.architecture(), PluginArchitecture::Embedded);

        // Serialization must not emit the absent optional fields (additive).
        let json = serde_json::to_string(&m).unwrap();
        assert!(!json.contains("architecture"));
        assert!(!json.contains("events_io"));
        assert!(!json.contains("protocol_version"));
    }

    #[test]
    fn new_manifest_with_gate4_fields_round_trips() {
        let json = r#"{
            "id": "modern",
            "name": "Modern",
            "mode": "embedded",
            "architecture": "wasm",
            "events_io": { "emits": ["modern.ready"], "consumes": ["db.ready"] },
            "protocol_version": 1
        }"#;
        let m = ModuleManifest::from_json(json.as_bytes()).expect("new manifest parses");
        // Explicit architecture wins over mode-derived default.
        assert_eq!(m.architecture(), PluginArchitecture::Wasm);
        let io = m.events_io.clone().unwrap();
        assert_eq!(io.emits, vec!["modern.ready"]);
        assert_eq!(io.consumes, vec!["db.ready"]);
        assert_eq!(m.protocol_version, Some(1));

        // Round-trip preserves the fields.
        let back: ModuleManifest =
            serde_json::from_str(&serde_json::to_string(&m).unwrap()).unwrap();
        assert_eq!(back.architecture, Some(PluginArchitecture::Wasm));
        assert_eq!(back.events_io, m.events_io);
        assert_eq!(back.protocol_version, Some(1));
    }

    #[test]
    fn manifest_with_loop2_fields_round_trips() {
        // Loop 2 (manifest consolidation): feature_flags / tool_types / suites
        // are first-class optional fields, no longer silently dropped.
        let json = r#"{
            "id": "loop2",
            "name": "Loop Two",
            "feature_flags": ["beta_ui", "ai"],
            "tool_types": ["exporter"],
            "suites": ["signage", "sme"]
        }"#;
        let m = ModuleManifest::from_json(json.as_bytes()).expect("loop2 manifest parses");
        assert_eq!(m.feature_flags, vec!["beta_ui", "ai"]);
        assert_eq!(m.tool_types, vec!["exporter"]);
        assert_eq!(m.suites, vec!["signage", "sme"]);

        // Round-trip preserves the fields.
        let back: ModuleManifest =
            serde_json::from_str(&serde_json::to_string(&m).unwrap()).unwrap();
        assert_eq!(back.feature_flags, m.feature_flags);
        assert_eq!(back.tool_types, m.tool_types);
        assert_eq!(back.suites, m.suites);
    }

    #[test]
    fn manifest_without_loop2_fields_parses_and_omits_on_serialize() {
        let m = ModuleManifest::from_json(br#"{"id":"plain","name":"Plain"}"#).unwrap();
        assert!(m.feature_flags.is_empty());
        assert!(m.tool_types.is_empty());
        assert!(m.suites.is_empty());
        // Empty vecs must not be emitted (additive / signature-stable).
        let json = serde_json::to_string(&m).unwrap();
        assert!(!json.contains("feature_flags"));
        assert!(!json.contains("tool_types"));
        assert!(!json.contains("suites"));
    }

    #[test]
    fn all_repo_manifests_parse() {
        // Loop 2 validate-all gate: every module-manifests/*.json in the repo
        // must deserialize with the current schema. Lists every offender.
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../module-manifests");
        assert!(dir.is_dir(), "module-manifests dir not found at {dir:?}");
        let mut failures = Vec::new();
        let mut count = 0usize;
        for entry in std::fs::read_dir(&dir).unwrap() {
            let path = entry.unwrap().path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            count += 1;
            let bytes = std::fs::read(&path).unwrap();
            if let Err(e) = ModuleManifest::from_json(&bytes) {
                failures.push(format!(
                    "{}: {e}",
                    path.file_name().unwrap().to_string_lossy()
                ));
            }
        }
        assert!(count > 0, "no manifests found in {dir:?}");
        assert!(
            failures.is_empty(),
            "{} manifest(s) failed to parse:\n{}",
            failures.len(),
            failures.join("\n")
        );
    }
}
