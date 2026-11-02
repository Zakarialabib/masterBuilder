//! R capstone (first slice): local module catalog + marketplace install.
//!
//! The full marketplace (remote registry over HTTP, versioning, update/rollback)
//! is a follow-up. This slice is the honest MVP: a **catalog** is a directory of
//! module manifests (`catalog/`) that act as an installable registry. The UI can
//! list available modules and install one — which copies the manifest into the
//! live `module-manifests/` dir, rescans, and activates it via the existing
//! `ModuleRegistry` machinery. No network; fully testable; reuses `scan` +
//! `ensure_active` so installed modules behave exactly like bundled ones.

use crate::error::AppError;
use crate::ipc::{current_actor, require_feature};
use master_modules::manifest::{dev_keyring, KeyRing};
use master_modules::{ModuleInfo, ModuleManifest};

/// Gate 5: pure signature-enforcement gate for the catalog install path.
///
/// Verifies a catalog manifest's `ManifestSignature` against a keyring before it
/// is written into `module-manifests/`. Kept Tauri-free (takes plain args) so it
/// is unit-testable. Rules:
///   (a) signed + valid signature → `Ok(())` (install proceeds);
///   (b) unsigned OR invalid signature → `Err("unsigned manifest rejected: <id>")`
///       (rejected in the normal, non-dev path);
///   (c) dev-mode exception (`dev_mode = true`) → unsigned/invalid is allowed
///       with a `tracing::warn!`, so local authoring against the dev keyring is
///       frictionless. The caller passes the backend `dev_mode` feature flag
///       (mirrors the frontend `useUi.devMode`).
///
/// The signature is verified over the *canonical* manifest bytes
/// (`ModuleManifest::canonical_json`), exactly as `sign_manifest` produced it.
pub fn verify_catalog_manifest(
    manifest: &ModuleManifest,
    keyring: &KeyRing,
    dev_mode: bool,
) -> Result<(), String> {
    let id = &manifest.id;
    let valid = manifest
        .signature
        .as_ref()
        .map(|sig| keyring.verify(&manifest.canonical_json(), sig))
        .unwrap_or(false);
    if valid {
        return Ok(());
    }
    if dev_mode {
        tracing::warn!(
            "dev-mode: allowing unsigned/invalid manifest '{}' (signature not verified against keyring)",
            id
        );
        return Ok(());
    }
    Err(format!("unsigned manifest rejected: {id}"))
}

/// A catalog entry: a manifest available to install.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CatalogEntry {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub classification: master_modules::ModuleClassification,
    /// Whether this module is already installed (present in module-manifests/).
    pub installed: bool,
    /// What the module provides (surfaced in the catalog UI so users can see
    /// value before installing). Lightweight string summaries.
    pub tables: Vec<String>,
    pub events: Vec<String>,
    pub capabilities: Vec<String>,
    pub config_keys: Vec<String>,
    /// Remote manifest URL (for entries coming from a registry index). `None`
    /// for local catalog entries.
    pub manifest_url: Option<String>,
}

fn cap_id(c: &master_modules::module::Capability) -> String {
    // Capability serializes as snake_case (e.g. "schema_provision"); trim quotes.
    serde_json::to_string(c)
        .ok()
        .map(|s| s.trim_matches('"').to_string())
        .unwrap_or_else(|| format!("{c:?}").to_lowercase())
}

fn manifest_to_entry(manifest: &ModuleManifest, installed: bool) -> CatalogEntry {
    CatalogEntry {
        id: manifest.id.clone(),
        name: manifest.name.clone(),
        version: manifest.version.clone(),
        description: manifest.description.clone(),
        classification: manifest.classification,
        installed,
        tables: manifest.tables.iter().map(|t| t.name.clone()).collect(),
        events: manifest.events.iter().map(|e| e.name.clone()).collect(),
        capabilities: manifest.capabilities.iter().map(cap_id).collect(),
        config_keys: manifest
            .config_fields
            .iter()
            .map(|c| c.key.clone())
            .collect(),
        manifest_url: None,
    }
}

/// List modules available in the catalog that are NOT yet installed.
#[tauri::command]
pub async fn catalog_list(
    state: tauri::State<'_, crate::app_state::AppState>,
) -> Result<Vec<CatalogEntry>, AppError> {
    let dir = state.catalog_dir.clone();
    if !dir.exists() {
        return Ok(vec![]);
    }
    let installed_ids: std::collections::HashSet<String> =
        state.modules.list().iter().map(|m| m.id.clone()).collect();
    let mut out = vec![];
    for entry in std::fs::read_dir(&dir)
        .map_err(|e| AppError::Io(format!("read catalog dir: {e}")))?
        .flatten()
    {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let bytes = std::fs::read(&path)
            .map_err(|e| AppError::Io(format!("read {}: {e}", path.display())))?;
        match ModuleManifest::from_json(&bytes) {
            Ok(manifest) => {
                let installed = installed_ids.contains(&manifest.id);
                out.push(manifest_to_entry(&manifest, installed));
            }
            Err(_) => continue, // skip malformed catalog entries
        }
    }
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}

/// Shared install path: write a manifest into the live `module-manifests/`
/// dir, rescan, and activate via the existing registry machinery.
fn install_manifest(
    bytes: &[u8],
    state: &tauri::State<'_, crate::app_state::AppState>,
) -> Result<ModuleInfo, AppError> {
    let manifest = ModuleManifest::from_json(bytes)
        .map_err(|e| AppError::Serialization(format!("invalid manifest: {e}")))?;
    // Gate 5: enforce the manifest signature before it ever lands in
    // `module-manifests/`. The `dev_mode` feature flag (mirrors the frontend
    // `useUi.devMode`) opens the dev exception; otherwise unsigned/invalid
    // manifests are rejected outright.
    let dev_mode = state.config.get_flag("dev_mode").unwrap_or(false);
    verify_catalog_manifest(&manifest, &dev_keyring(), dev_mode).map_err(AppError::Forbidden)?;
    let id = manifest.id.clone();
    let manifests_dir = state.manifests_dir.clone();
    std::fs::create_dir_all(&manifests_dir)
        .map_err(|e| AppError::Io(format!("create manifests dir: {e}")))?;
    let dest = manifests_dir.join(format!("{id}.json"));
    std::fs::write(&dest, bytes)
        .map_err(|e| AppError::Io(format!("write {}: {e}", dest.display())))?;

    // Rescan (reuses scan + start_active) then activate the newly added module.
    state.modules.rescan(&manifests_dir);
    state
        .modules
        .ensure_active(&id)
        .map_err(|e| AppError::Internal(format!("activate {id}: {e}")))?;

    state
        .modules
        .list()
        .into_iter()
        .find(|m| m.id == id)
        .ok_or_else(|| AppError::NotFound(format!("module '{id}' after install")))
}

/// Install a catalog module: copy its manifest into `module-manifests/`, rescan,
/// and activate it via the existing registry machinery.
#[tauri::command]
pub async fn catalog_install(
    id: String,
    state: tauri::State<'_, crate::app_state::AppState>,
) -> Result<ModuleInfo, AppError> {
    require_feature(&state, &current_actor(&state), "catalog:install")?;
    let catalog_dir = state.catalog_dir.clone();
    let src = std::fs::read_dir(&catalog_dir)
        .map_err(|e| AppError::Io(format!("read catalog dir: {e}")))?
        .flatten()
        .find_map(|entry| {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                return None;
            }
            let bytes = std::fs::read(&path).ok()?;
            let manifest = ModuleManifest::from_json(&bytes).ok()?;
            (manifest.id == id).then_some(bytes)
        })
        .ok_or_else(|| AppError::NotFound(format!("catalog module '{id}' not found")))?;
    install_manifest(&src, &state)
}

/// Install a module manifest fetched from a remote URL (registry install).
#[tauri::command]
pub async fn catalog_install_remote(
    url: String,
    state: tauri::State<'_, crate::app_state::AppState>,
) -> Result<ModuleInfo, AppError> {
    require_feature(&state, &current_actor(&state), "catalog:install")?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| AppError::Network(e.to_string()))?;
    let bytes = client
        .get(&url)
        .send()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?
        .error_for_status()
        .map_err(|e| AppError::Network(e.to_string()))?
        .bytes()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?;
    install_manifest(&bytes, &state)
}

/// Fetch a module manifest from a remote URL and return it as a catalog entry.
///
/// This is the minimal first slice of the remote marketplace: it downloads the
/// manifest JSON over HTTP (using the `reqwest` dependency already on the crate)
/// and normalises it to `CatalogEntry`. Versioning / update-rollback is a
/// follow-up. `installed` is reported `false` because a remote fetch does not
/// (yet) mutate the local `module-manifests/` dir.
#[tauri::command]
pub async fn catalog_fetch(
    url: String,
    state: tauri::State<'_, crate::app_state::AppState>,
) -> Result<CatalogEntry, AppError> {
    require_feature(&state, &current_actor(&state), "catalog:fetch")?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| AppError::Network(e.to_string()))?;
    let bytes = client
        .get(&url)
        .send()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?
        .error_for_status()
        .map_err(|e| AppError::Network(e.to_string()))?
        .bytes()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?;
    let manifest = master_modules::ModuleManifest::from_json(&bytes)
        .map_err(|e| AppError::Serialization(format!("invalid manifest from {url}: {e}")))?;
    Ok(manifest_to_entry(&manifest, false))
}

/// Fetch a remote registry index (a JSON document listing available modules
/// with versions) and return normalized catalog entries. The index schema:
/// `{ "registry": string, "entries": [ { id, name, version, description,
/// classification, manifest_url, tables?, events?, capabilities?, config_keys? } ] }`.
#[derive(serde::Deserialize)]
struct RegistryIndexEntry {
    id: String,
    name: String,
    version: String,
    description: Option<String>,
    classification: Option<master_modules::ModuleClassification>,
    manifest_url: Option<String>,
    tables: Option<Vec<String>>,
    events: Option<Vec<String>>,
    capabilities: Option<Vec<String>>,
    config_keys: Option<Vec<String>>,
}

#[derive(serde::Deserialize)]
struct RegistryIndex {
    #[serde(default)]
    entries: Vec<RegistryIndexEntry>,
}

#[tauri::command]
pub async fn catalog_registry_fetch(
    url: String,
    state: tauri::State<'_, crate::app_state::AppState>,
) -> Result<Vec<CatalogEntry>, AppError> {
    require_feature(&state, &current_actor(&state), "catalog:fetch")?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| AppError::Network(e.to_string()))?;
    let bytes = client
        .get(&url)
        .send()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?
        .error_for_status()
        .map_err(|e| AppError::Network(e.to_string()))?
        .bytes()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?;
    let index: RegistryIndex = serde_json::from_slice(&bytes)
        .map_err(|e| AppError::Serialization(format!("invalid registry index from {url}: {e}")))?;
    let installed_ids: std::collections::HashSet<String> =
        state.modules.list().iter().map(|m| m.id.clone()).collect();
    let mut out = index
        .entries
        .into_iter()
        .map(|e| CatalogEntry {
            id: e.id.clone(),
            name: e.name,
            version: e.version,
            description: e.description.unwrap_or_default(),
            classification: e
                .classification
                .unwrap_or(master_modules::ModuleClassification::Optional),
            installed: installed_ids.contains(&e.id),
            tables: e.tables.unwrap_or_default(),
            events: e.events.unwrap_or_default(),
            capabilities: e.capabilities.unwrap_or_default(),
            config_keys: e.config_keys.unwrap_or_default(),
            manifest_url: e.manifest_url,
        })
        .collect::<Vec<_>>();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use master_modules::manifest::{dev_signing_key, sign_manifest};

    fn base_manifest() -> ModuleManifest {
        ModuleManifest::from_json(
            br#"{"id":"notes","name":"Notes","version":"1.0.0","capabilities":["db_read"]}"#,
        )
        .expect("parse test manifest")
    }

    fn dev_sign(manifest: &mut ModuleManifest) {
        let sig = sign_manifest(&manifest.canonical_json(), &dev_signing_key(), "dev");
        manifest.signature = Some(sig);
    }

    #[test]
    fn valid_dev_signed_manifest_passes_gate() {
        let mut m = base_manifest();
        dev_sign(&mut m);
        // Rule (a): signed + valid → install (non-dev path).
        assert!(verify_catalog_manifest(&m, &dev_keyring(), false).is_ok());
    }

    #[test]
    fn unsigned_manifest_rejected_in_non_dev() {
        let m = base_manifest();
        // Rule (b): unsigned + not dev-mode → rejected with a clear message.
        let err = verify_catalog_manifest(&m, &dev_keyring(), false).unwrap_err();
        assert_eq!(err, "unsigned manifest rejected: notes");
    }

    #[test]
    fn tampered_signature_rejected_in_non_dev() {
        let mut m = base_manifest();
        dev_sign(&mut m);
        // Tamper the manifest after signing → canonical bytes change → invalid.
        m.name = "Tampered".into();
        let err = verify_catalog_manifest(&m, &dev_keyring(), false).unwrap_err();
        assert_eq!(err, "unsigned manifest rejected: notes");
    }

    #[test]
    fn dev_mode_allows_unsigned() {
        let m = base_manifest();
        // Rule (c): dev-mode exception allows unsigned (with tracing warning).
        assert!(verify_catalog_manifest(&m, &dev_keyring(), true).is_ok());
    }
}
