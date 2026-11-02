//! Host-side integration test: `ModuleRegistry` scan-time signature
//! enforcement (Phase Q) + lifecycle. Uses a throwaway on-disk SQLite DB and a
//! temp manifest directory so it never touches the real `module-manifests/`.

use master::modules::ModuleRegistry;
use master_modules::manifest::{dev_keyring, dev_signing_key, sign_manifest, ManifestSignature};
use master_modules::{
    Capability, ModuleClassification, ModuleManifest, ModuleRequest, ModuleStatus,
};
use std::sync::Arc;

fn temp_db() -> master::db::DbPool {
    let unique = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir =
        std::env::temp_dir().join(format!("master_test_db_{}_{}", std::process::id(), unique));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("test.db");
    let pool = master::db::open(&path).expect("open temp db");
    master::db::run_migrations(&pool, master::db::BUNDLED_MIGRATIONS).expect("migrate");
    pool
}

fn write_manifest(dir: &std::path::Path, name: &str, manifest: &ModuleManifest, signed: bool) {
    // Sign the canonical (signature-free) bytes, then write the manifest WITH
    // the signature attached — matching how the host verifies (canonical_json).
    let canon = manifest.canonical_json();
    let sig = if signed {
        Some(sign_manifest(&canon, &dev_signing_key(), "dev"))
    } else {
        None
    };
    let final_manifest = ModuleManifest {
        signature: sig,
        ..manifest.clone()
    };
    let json = serde_json::to_vec(&final_manifest).expect("re-serialize");
    std::fs::write(dir.join(format!("{name}.json")), json).expect("write manifest");
}

fn base_manifest(id: &str) -> ModuleManifest {
    ModuleManifest {
        id: id.into(),
        name: id.into(),
        description: String::new(),
        manifest_version: master_modules::MANIFEST_VERSION,
        version: "0.1.0".into(),
        classification: ModuleClassification::App,
        dependencies: vec![],
        tables: vec![],
        events: vec![],
        config_fields: vec![],
        always_active: false,
        mode: master_modules::ModuleMode::Embedded,
        capabilities: vec![Capability::DbWrite],
        signature: None,
        architecture: None,
        events_io: None,
        feature_flags: vec![],
        tool_types: vec![],
        suites: vec![],
        protocol_version: None,
    }
}

#[test]
fn open_mode_loads_unsigned_manifests() {
    let pool = temp_db();
    let dir = std::env::temp_dir().join(format!("master_test_mods_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    write_manifest(&dir, "unsigned_a", &base_manifest("unsigned_a"), false);

    let cfg = Arc::new(master::config::ConfigService::new(pool.clone()));
    let lic = Arc::new(master::licensing::EntitlementEngine::new(pool.clone()));
    // Open mode: enforce_manifest_signing flag OFF → ring empty → no quarantine.
    cfg.set_flag("enforce_manifest_signing", false).unwrap();

    let reg = ModuleRegistry::new(pool, cfg, lic);
    reg.scan(&dir);
    assert_eq!(
        reg.list().len(),
        1,
        "unsigned manifest should load in open mode"
    );
    assert_eq!(reg.status("unsigned_a"), Some(ModuleStatus::Registered));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn enforced_mode_quarantines_unsigned() {
    let pool = temp_db();
    let dir = std::env::temp_dir().join(format!("master_test_mods_q_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    write_manifest(&dir, "good", &base_manifest("good"), true); // signed
    write_manifest(&dir, "bad", &base_manifest("bad"), false); // unsigned

    let cfg = Arc::new(master::config::ConfigService::new(pool.clone()));
    let lic = Arc::new(master::licensing::EntitlementEngine::new(pool.clone()));
    // Enforced mode: seed dev keyring → unsigned manifests must be quarantined.
    cfg.set_flag("enforce_manifest_signing", true).unwrap();

    let reg = ModuleRegistry::new(pool, cfg, lic);
    reg.scan(&dir);
    assert_eq!(
        reg.status("good"),
        Some(ModuleStatus::Registered),
        "signed loads"
    );
    assert_eq!(
        reg.status("bad"),
        Some(ModuleStatus::Failed),
        "unsigned quarantined"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn always_active_modules_start_at_boot() {
    let pool = temp_db();
    let dir = std::env::temp_dir().join(format!("master_test_mods_a_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    let mut m = base_manifest("auto");
    m.always_active = true;
    m.capabilities = vec![Capability::DbWrite];
    write_manifest(&dir, "auto", &m, false);

    let cfg = Arc::new(master::config::ConfigService::new(pool.clone()));
    let lic = Arc::new(master::licensing::EntitlementEngine::new(pool.clone()));
    cfg.set_flag("enforce_manifest_signing", false).unwrap();

    let reg = ModuleRegistry::new(pool, cfg, lic);
    reg.scan(&dir);
    reg.start_active();
    assert_eq!(
        reg.status("auto"),
        Some(ModuleStatus::Active),
        "always_active starts"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

// `dev_keyring` is referenced to assert the dev signing ceremony validates the
// round trip end-to-end through the registry's trust anchor.
#[test]
fn dev_keyring_validates_signed_bytes() {
    let ring = dev_keyring();
    let bytes = serde_json::to_vec(&base_manifest("x")).unwrap();
    let sig: ManifestSignature = sign_manifest(&bytes, &dev_signing_key(), "dev");
    assert!(ring.verify(&bytes, &sig));
    assert!(!ring.verify(b"{\"id\":\"tampered\"}", &sig));
}

/// Real module proof: the `notes` manifest is wired to `NotesModule`, which
/// provisions + seeds its `notes` table on start. This asserts the table exists
/// and holds the seeded welcome row — i.e. the module is functional, not a
/// placeholder.
#[test]
fn notes_module_provisions_and_seeds_table() {
    use master::db::dynamic::query;
    use master_modules::query::QueryRequest;

    let pool = temp_db();
    let dir = std::env::temp_dir().join(format!("master_test_mods_notes_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    let mut m = base_manifest("notes");
    m.name = "Notes".into();
    m.always_active = true;
    m.capabilities = vec![
        Capability::SchemaProvision,
        Capability::DbRead,
        Capability::DbWrite,
        Capability::Emit,
    ];
    write_manifest(&dir, "notes", &m, false);

    let cfg = Arc::new(master::config::ConfigService::new(pool.clone()));
    let lic = Arc::new(master::licensing::EntitlementEngine::new(pool.clone()));
    cfg.set_flag("enforce_manifest_signing", false).unwrap();

    let reg = ModuleRegistry::new(pool.clone(), cfg, lic);
    reg.scan(&dir);
    reg.start_active();
    assert_eq!(
        reg.status("notes"),
        Some(ModuleStatus::Active),
        "notes module active"
    );

    // The table must now exist and contain the seeded welcome row.
    let conn = pool.get().expect("pool");
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM notes", [], |r| r.get(0))
        .expect("notes table exists + seeded");
    assert!(count >= 1, "notes table seeded with at least one row");

    // And we can read it back through the capability-bus query path.
    let mut qconn = pool.get().expect("pool");
    let res = query(
        &mut qconn,
        &QueryRequest {
            table: "notes".into(),
            filters: vec![],
            order_by: String::new(),
            desc: false,
            limit: 100,
            offset: 0,
        },
    )
    .expect("query notes");
    assert!(!res.rows.is_empty(), "notes query returns rows");
    let _ = std::fs::remove_dir_all(&dir);
}
