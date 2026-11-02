//! Throwaway signing tool: emits a dev-signed `crm` module manifest into
//! `module-manifests/crm.json` (relative to cwd). Run with
//! `cargo run -p master-modules --example sign_crm`. Not shipped in the app.

use master_modules::manifest::{dev_signing_key, sign_manifest};
use master_modules::{Capability, ModuleClassification, ModuleManifest, ModuleMode};
use std::fs;

fn main() {
    let manifest = ModuleManifest {
        id: "crm".into(),
        name: "CRM".into(),
        description: "Customer relationship management — CV2 convergence pilot.".into(),
        manifest_version: master_modules::MANIFEST_VERSION,
        version: "0.1.0".into(),
        classification: ModuleClassification::App,
        dependencies: vec![],
        tables: vec![
            master_modules::ModuleTable {
                name: "crm_contacts".into(),
                shared: false,
                description: Some("CRM contacts".into()),
            },
            master_modules::ModuleTable {
                name: "crm_deals".into(),
                shared: false,
                description: Some("CRM deals".into()),
            },
        ],
        events: vec![
            master_modules::ModuleEvent {
                name: "crm.ready".into(),
                description: Some("schema provisioned".into()),
                direction: master_modules::EventDirection::Publishes,
            },
            master_modules::ModuleEvent {
                name: "contact.created".into(),
                description: None,
                direction: master_modules::EventDirection::Publishes,
            },
        ],
        config_fields: vec![],
        always_active: false,
        mode: ModuleMode::Embedded,
        // Phase Q: declare exactly the capabilities the CRM needs (deny-by-default).
        capabilities: vec![
            Capability::SchemaProvision,
            Capability::DbRead,
            Capability::DbWrite,
            Capability::Emit,
            Capability::Entitlement,
        ],
        signature: None,
        architecture: None,
        events_io: None,
        feature_flags: vec![],
        tool_types: vec![],
        suites: vec![],
        protocol_version: None,
    };

    // Canonical JSON (signature omitted), then sign with the dev key. The host
    // verifies against `canonical_json()`, so the signed bytes must match.
    let json = manifest.canonical_json();
    let sig = sign_manifest(&json, &dev_signing_key(), "dev");
    let signed: ModuleManifest = ModuleManifest {
        signature: Some(sig),
        ..manifest
    };

    let out = serde_json::to_string_pretty(&signed).expect("serialize signed");
    let dir = std::path::Path::new("module-manifests");
    let _ = fs::create_dir_all(dir);
    let path = dir.join("crm.json");
    fs::write(&path, out).expect("write");
    println!("wrote signed manifest -> {}", path.display());
}
