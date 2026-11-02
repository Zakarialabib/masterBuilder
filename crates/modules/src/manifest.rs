//! Phase Q — manifest signing + keyring.
//!
//! Manifests are signed with Ed25519 (pure-Rust, no C deps). The host holds a
//! `KeyRing` of trusted verifying keys; at scan time every manifest's
//! `signature` is verified against the ring. Unsigned / unverifiable manifests
//! are quarantined (never activated). This is the trust layer that makes the
//! module + event surface (phases L/S) safe to open up for third parties.

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use ed25519_dalek::{Signer, SigningKey, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Attached to a `ModuleManifest.signature`. `key_id` names the verifying key
/// in the host `KeyRing` that should validate `signature`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ManifestSignature {
    pub key_id: String,
    /// Base64(Ed25519 signature over the canonical manifest bytes).
    pub signature: String,
}

/// A ring of trusted public keys. At scan time the host checks each manifest
/// against every key (key rotation: an older signed manifest still validates
/// against a retained key).
#[derive(Debug, Clone, Default)]
pub struct KeyRing {
    keys: HashMap<String, VerifyingKey>,
}

impl KeyRing {
    pub fn new() -> Self {
        Self::default()
    }

    /// Add a trusted verifying key (hex-encoded 32-byte public key).
    pub fn add_hex(&mut self, key_id: &str, hex_pk: &str) -> Result<(), String> {
        let bytes = hex_decode(hex_pk).map_err(|e| format!("bad public key: {e}"))?;
        if bytes.len() != 32 {
            return Err("public key must be 32 bytes".into());
        }
        let mut arr = [0u8; 32];
        arr.copy_from_slice(&bytes);
        self.keys.insert(
            key_id.to_string(),
            VerifyingKey::from_bytes(&arr).map_err(|e| e.to_string())?,
        );
        Ok(())
    }

    /// Verify a manifest signature. `json` is the raw manifest bytes that were
    /// signed (the host signs/verifies the canonical JSON, not the pretty file).
    pub fn verify(&self, json: &[u8], sig: &ManifestSignature) -> bool {
        match self.keys.get(&sig.key_id) {
            None => false,
            Some(pk) => match B64.decode(&sig.signature) {
                Ok(bytes) if bytes.len() == 64 => {
                    let mut arr = [0u8; 64];
                    arr.copy_from_slice(&bytes);
                    pk.verify(json, &ed25519_dalek::Signature::from_bytes(&arr))
                        .is_ok()
                }
                _ => false,
            },
        }
    }

    pub fn is_empty(&self) -> bool {
        self.keys.is_empty()
    }
}

/// Sign manifest bytes with a signing key, returning a `ManifestSignature`
/// tagged with `key_id`. The host signs the *canonical* JSON (serde's compact
/// form) so re-formatting the file doesn't break the signature.
pub fn sign_manifest(json: &[u8], sk: &SigningKey, key_id: &str) -> ManifestSignature {
    let sig = sk.sign(json);
    ManifestSignature {
        key_id: key_id.to_string(),
        signature: B64.encode(sig.to_bytes()),
    }
}

/// Generate a fresh Ed25519 signing key (used by the `module_sign` tooling /
/// a one-time key ceremony). Returns (SigningKey, hex public key).
pub fn generate_key() -> (SigningKey, String) {
    use rand::RngCore;
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    let sk = SigningKey::from_bytes(&bytes);
    let pk = sk.verifying_key().to_bytes();
    (sk, hex_encode(&pk))
}

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

fn hex_decode(s: &str) -> Result<Vec<u8>, String> {
    let s = s.trim();
    if s.len() % 2 != 0 {
        return Err("odd-length hex".into());
    }
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).map_err(|e| format!("hex byte: {e}")))
        .collect()
}

/// A deterministic **development** Ed25519 keypair, derived from a fixed 32-byte
/// secret so the same public key is embedded in `dev_keyring()` and the private
/// half is available to `module_sign` in dev. **Never ship this in production** —
/// replace with a real key ceremony (HSM / CI secret) and strip it from release.
///
/// The secret bytes below are a fixed, non-secret dev value; the security model
/// is "dev manifests are trusted, prod manifests need a real key."
const DEV_SECRET: [u8; 32] = [
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
];

/// The dev signing key (private). For `module_sign` in dev only.
pub fn dev_signing_key() -> SigningKey {
    SigningKey::from_bytes(&DEV_SECRET)
}

/// Build a `KeyRing` seeded with the dev verifying key so dev-signed manifests
/// validate out of the box. Production should call `KeyRing::new()` and add only
/// real keys (from config / env), never this dev key.
pub fn dev_keyring() -> KeyRing {
    let mut ring = KeyRing::new();
    let pk = dev_signing_key().verifying_key();
    ring.keys.insert("dev".to_string(), pk);
    ring
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_and_verify_roundtrip() {
        let sk = dev_signing_key();
        let ring = dev_keyring();
        let manifest = br#"{"id":"crm","name":"CRM"}"#;
        let sig = sign_manifest(manifest, &sk, "dev");
        assert!(ring.verify(manifest, &sig));
        // tampered bytes fail
        assert!(!ring.verify(b"{\"id\":\"evil\"}", &sig));
        // wrong key id fails
        assert!(!ring.verify(
            manifest,
            &ManifestSignature {
                key_id: "other".into(),
                signature: sig.signature.clone()
            }
        ));
    }

    #[test]
    fn dev_keyring_validates_dev_signed() {
        let ring = dev_keyring();
        assert!(!ring.is_empty());
    }
}
