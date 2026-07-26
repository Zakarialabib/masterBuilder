# Module Signing & Capability Enforcement (Phase Q)

Phase Q closes two gaps from the modularity comparison (Part 1 §1.3): the capability-bus is
currently **advisory**, and third-party manifests have **no trust model**. This spec makes
capability requests deny-by-default and gives manifests an Ed25519 signature so untrusted
manifests are quarantined rather than loaded.

> Read [MODULE-CONTRACT.md](./module-contract.md) and
> [MODULAR-COMPARISON-AND-ROADMAP.md Part 2 §2.3 (Phase Q)](./../platform/modular-comparison-and-roadmap.md)
> first. Q depends on L (the `Module` trait + EventBus) and P (Models).

---

## 1. Problem statement

Before Q the capability-bus (`CanStore` / `CanConfig` / `CanLog` / `CanEmit` / `CanEnqueue`) let
any module request any capability, with three gaps:

- **No declared contract.** A manifest did not enumerate allowed capabilities, so the host could
  not refuse one it never asked for.
- **No enforcement.** No `CapabilityGate` existed; transports forwarded `ModuleRequest`s unchecked.
- **No trust model.** Any `module-manifests/*.json` would load — no way to tell first-party from
  untrusted.

Q adds a declared `capabilities` list, a `CapabilityGate` enforcing it at the transport boundary,
and Ed25519 signatures so unverifiable manifests are quarantined.

---

## 2. Capability model

A `Module` gets a `CapabilitySet` at start, built from the manifest's declared capabilities — never
from what it merely wishes to use.

```rust
pub enum Capability {
    SchemaProvision, DbRead, DbWrite, ConfigRead, ConfigWrite,
    Emit, Entitlement, NetworkFetch, ModuleRequest, Admin,
}

pub enum CapabilitySet {
    GrantAll,                    // infra/admin modules that touch everything
    Allow(HashSet<Capability>),  // built from the manifest; everything else denied
}

impl CapabilitySet {
    pub fn from_declared(declared: &[String]) -> CapabilitySet { /* ... */ }
    pub fn allows(&self, cap: &Capability) -> bool { /* ... */ }
}
```

`CapabilitySet::from_declared(manifest.capabilities)` runs once at registration. Unknown strings are
skipped. Deny-by-default: anything not in the set returns `false` from `allows`.

---

## 3. Enforcement: `CapabilityGate`

`CapabilityGate` wraps every transport (embedded / sidecar / standalone). It intercepts the
capability probe and forwards everything else, so checks are invisible to ordinary module code.

```rust
impl Transport for CapabilityGate<T: Transport> {
    fn send(&self, req: ModuleRequest) -> Result<ModuleResponse, ModuleError> {
        match req {
            ModuleRequest::Can(cap) =>
                Ok(ModuleResponse::Allowed(self.caps.allows(&cap))),
            other => self.inner.send(other),
        }
    }
}
```

A module that requests an undeclared capability fails loudly at the boundary:

```rust
if !self.caps.allows(&required_cap) {
    return Err(ModuleError::Denied(format!("capability '{}' denied", cap_name)));
}
```

A module cannot grab a capability it did not declare; the failure is a structured
`ModuleError::Denied`, not a silent grant.

---

## 4. `ProvisionSchema` — modules own their tables

A module provisions its own schema **through the bus**, no host code. The SDK `model::TableSpec`
is mapped by `HostTransport` into a host `CreateTableRequest`:

```rust
// SDK (module side)
let spec = model::TableSpec::new("crm_contacts")
    .column("email", ColumnType::Text, true)
    .column("company", ColumnType::Text, false);
module.provision_schema(spec)?;

// Host side — HostTransport maps TableSpec -> CreateTableRequest on modules.db
fn on_provision_schema(spec: TableSpec) -> CreateTableRequest { /* ... */ }
```

Holding `SchemaProvision` (+ `DbRead`/`DbWrite`), the module evolves its own schema via
`CreateTableRequest` without the host shipping migrations.

---

## 5. Signing: Ed25519

`ed25519-dalek` 2.x, signing the **canonical JSON** (encoded bytes, not pretty source).

```rust
pub struct ManifestSignature { pub key_id: String, pub signature: Vec<u8> }

pub struct KeyRing { keys: HashMap<String, VerifyingKey> }

/// Deterministic dev keypair — fixed secret. NEVER ship in production.
pub fn dev_keyring() -> KeyRing { /* fixed seed -> SigningKey */ }

pub fn sign_manifest(json: &str, sk: &SigningKey) -> ManifestSignature { /* ... */ }
pub fn verify(json: &str, sig: &ManifestSignature, ring: &KeyRing) -> bool { /* ... */ }
```

`sign_manifest` signs canonical JSON; `verify` looks up `key_id` in the ring and checks the
signature. A manifest whose `key_id` is absent — or whose signature mismatches — fails.

---

## 6. Opt-in enforcement (`enforce_manifest_signing`)

Off by default, so existing unsigned bundles keep loading.

```toml
enforce_manifest_signing = false  # default: open mode
```

- **Off (open mode).** Unsigned manifests load as today; `KeyRing` empty. Keeps dev/CI green.
- **On (enforced).** Ring seeded with `dev_keyring()` (production swaps in real keys). A manifest
  that fails `verify` is **QUARANTINED** — registered `ModuleStatus::Failed`, not started:

```rust
match verify(json, sig, &ring) {
    true  => registry.activate(id),
    false => registry.mark_failed(id, "manifest signature verification failed"),
}
```

---

## 7. IPC surface

```rust
fn module_sign(manifest: &ModuleManifest) -> Result<ManifestSignature, ModuleError>;
fn module_verify(manifest: &ModuleManifest) -> Result<bool, ModuleError>;
```

The Modules page badges a manifest *trusted* / *untrusted* / *unsigned* via `module_verify`, and
`module_sign` signs a freshly authored manifest with the dev key during development.

---

## 8. Threat model & production note

**Addressed:** a planted manifest requesting `Admin`/`NetworkFetch` — blocked (needs a ring key
*and* the gate still enforces the declared set); a module using an undeclared capability — blocked
by `CapabilityGate::send`; a manifest tampered after signing — `verify` fails, quarantined.

**Not addressed (by design):** runtime code injection / sidecar binary compromise (Phase N bounds
that — sidecar only, no `libloading`); which *human* may publish a key (distribution/trust policy,
Phase R).

**Production note:** `dev_keyring()` is dev-only. Seed `KeyRing` with real keys before release —
generate per-release signing keys (CI-signed artifacts), store verifying keys in the bundle, and
consider hardware-backed keys (HSM / code-signing certs) so a leaked dev secret cannot impersonate
a first-party manifest.

---

## 9. Install flow enforcement (Gate 5)

Signing is enforced at the **catalog install boundary**, not just at scan time. Every catalog
install path (`catalog_install`, `catalog_install_remote`, and the URL-preview install in
`src/routes/Catalog.tsx`) funnels through `install_manifest` in `src-tauri/src/catalog.rs`, which
calls the pure, Tauri-free gate `verify_catalog_manifest(manifest, keyring, dev_mode)` **before**
the manifest is written into `module-manifests/`.

### Rules

- **(a) Signed + valid → install.** The manifest carries a `signature` whose base64 Ed25519
  bytes verify against the keyring (`dev_keyring()` here) over the *canonical* manifest bytes
  (`ModuleManifest::canonical_json()`, i.e. the manifest re-serialized with `signature` omitted).
- **(b) Unsigned or invalid → reject.** Missing signature, unknown `key_id`, or a signature that
  no longer matches the canonical bytes (e.g. the manifest was tampered after signing) returns
  `Err("unsigned manifest rejected: <id>")`, surfaced as an `AppError::Forbidden` at the IPC
  boundary and shown to the user as an **"Install failed"** toast via
  `src/stores/notifications.ts` (`notify.error(...)` in `Catalog.tsx`).
- **(c) Dev-mode exception.** When the backend `dev_mode` feature flag is on (via
  `ConfigService::get_flag("dev_mode")`, mirroring the frontend `useUi.devMode` toggle), an
  unsigned/invalid manifest is **allowed** with a `tracing::warn!` so local authoring against the
  dev keyring is frictionless. This is the documented dev path; production runs with `dev_mode`
  off and only dev/real-key-signed manifests install.

> Design note: Master's backend has no dedicated "dev-mode" service — dev-mode lives frontend-side
> in `useUi.devMode`. The install gate reuses the existing `feature_flags` KV
> (`ConfigService`), reading a `dev_mode` flag, so the exception is opt-in and secure-by-default
> (absent flag = enforce).

### How to sign a catalog entry with the dev keyring

Use the permanent example helper in `crates/modules/examples/sign_manifest_dev.rs`:

```bash
cargo run -p master-modules --example sign_manifest_dev -- catalog/notes.json
```

It prints a `ManifestSignature` (`key_id: "dev"` + base64 signature) computed over the manifest's
canonical bytes. Paste it into the manifest's `"signature"` field, e.g. in `catalog/notes.json`:

```json
"signature": {
  "key_id": "dev",
  "signature": "<base64 Ed25519 signature>"
}
```

Re-run the helper any time you change other manifest fields — the signature is over the canonical
content, so any edit invalidates the old signature (which is exactly rule (b) doing its job).
