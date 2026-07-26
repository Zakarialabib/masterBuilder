//! Dev helper: sign a module manifest JSON file with the embedded dev keyring
//! and print the resulting `ManifestSignature` (key_id + base64 signature).
//!
//! Usage:
//!   cargo run -p master-modules --example sign_manifest_dev -- path/to/manifest.json
//!
//! The signature is computed over the *canonical* manifest bytes (the manifest
//! re-serialized with its `signature` field omitted), exactly as the host
//! verifies it. Paste the printed object into the manifest's `"signature"` field.
//!
//! DEV ONLY — the dev key is a fixed, non-secret seed. Production manifests must
//! be signed by a real key ceremony key, never this one.

use master_modules::manifest::{dev_signing_key, sign_manifest};
use master_modules::ModuleManifest;

fn main() {
    let path = std::env::args()
        .nth(1)
        .expect("usage: sign_manifest_dev <manifest.json>");
    let bytes = std::fs::read(&path).expect("read manifest file");
    let manifest = ModuleManifest::from_json(&bytes).expect("parse manifest");
    let canonical = manifest.canonical_json();
    let sig = sign_manifest(&canonical, &dev_signing_key(), "dev");
    println!(
        "{}",
        serde_json::to_string_pretty(&sig).expect("serialize signature")
    );
}
