# Spec — Licensing & Entitlements

> Phases **I** (done) + **Q** (next). Companion to `docs/MONETIZATION.md` and
> `docs/NAMING-CONVENTION.md §11`.

---

## 1. Overview

- **One-line purpose:** express paid capabilities as an optional `licensing` module + feature flags, gated by an `EntitlementEngine` — never a hardcoded paywall.
- **Why it exists:** monetization must slot into the module system (not fork the UI); one gating surface serves Master (the pattern informed by Simple-Signage / smeMaster reference). Phase I + Q in `PLAN.md`.
- **Layer:** `licensing` optional module (Rust, `src-tauri/src/licensing/mod.rs`) + React paywall (`src/components/Paywall.tsx`) + capability bus (`crates/modules/src/module.rs`, `manifest.rs`).

## 2. Scope

**In scope**
- Declarative tier map (`FEATURE_TIERS`) resolved by `EntitlementEngine::check`.
- One injection point: `Module::start` is gated, not per-command (phase I).
- Deny-by-default `Can*` capability check at `Module::start` (phase Q).
- Ed25519 manifest signing + quarantine of unsigned manifests at scan (phase Q).

**Out of scope** (locked per `PLAN.md §5`)
- Per-command paywall checks, runtime-loaded compiled 3rd-party binaries.
- HW binding / real key ceremony (dev key only — see `manifest.rs DEV_SECRET`).

## 3. Status & checklist

> Status: `in-progress` (I done, Q done — signing + deny-by-default enforcement shipped per DECISIONS §30/§42). Rows from `PLAN.md` phases I + Q.

- [x] Entitlement engine (`EntitlementEngine`) with `check(feature)`, tier map, `license` table — `src-tauri/src/licensing/mod.rs`.
- [x] Paywall UI triggered by entitlement errors — `src/components/Paywall.tsx`, `src/hooks/useLicense.ts` (`useEntitlement`).
- [x] Single gating injection point at `Module::start` (not per-command) — `PLAN.md` phase I.
- [x] `CapabilitySet` deny-by-default already implemented (`allows` returns false unless granted) — `crates/modules/src/module.rs`.
- [x] Ed25519 signing primitives present — `sign_manifest`, `ManifestSignature`, `KeyRing`, `dev_signing_key` in `crates/modules/src/manifest.rs`.
- [x] Wire deny-by-default `Can*` check into `Module::start` host-side — phase Q (shipped §30, `CapabilityGate`).
- [x] Connect `sign_manifest`/verify to the scan pipeline; quarantine unsigned manifests — phase Q (shipped §30).
- [ ] Consolidate `LicenseTier` to ONE definition (NC-2) — flagged; no source change required for doc truth.

## 4. Architecture & contract

Entitlements are resolved by one call: `owned? → plan_grants? → deny`. The engine
is Rust-authoritative; the UI only renders the paywall on denial.

```rust
// src-tauri/src/licensing/mod.rs — single resolution point
pub struct EntitlementEngine { pool: DbPool, cache: RwLock<LicenseStatus> }
impl EntitlementEngine {
    pub fn activate(&self, key: &str) -> Result<LicenseStatus, AppError>; // key → tier
    pub fn check(&self, feature: &str) -> bool; // tier.rank() >= required_tier(feature)
}

// crates/modules/src/module.rs — deny-by-default capability gate
pub enum Capability { SchemaProvision, DbRead, DbWrite, ConfigRead, Emit, Entitlement, NetworkFetch, … All }
impl CapabilitySet { pub fn allows(&self, cap: Capability) -> bool { self.grant_all || self.caps.contains(&cap) } }

// crates/modules/src/manifest.rs — Ed25519 trust layer
pub fn sign_manifest(json: &[u8], sk: &SigningKey, key_id: &str) -> ManifestSignature;
pub struct ManifestSignature { pub key_id: String, pub signature: String } // Base64(Ed25519)
pub struct KeyRing { … } // verify(json, &sig) → false if unsigned/unverifiable ⇒ quarantine
```

UI binds via IPC: `useLicense()` → `ipc.licenseStatus()`, `useActivateLicense()` →
`ipc.licenseActivate(key)`; `Paywall` shows tiers + perks, calls activate on `PRO-XXXX`/`ENT-XXXX`.

## 5. Todo (next)

- [ ] **Q1** — Capability gate at `Module::start`: host calls `ctx.can(cap)` (deny-by-default) before activating; unentitled modules stay `inactive`. Done when every `Can*` request fails closed for modules lacking the capability.
- [ ] **Q2** — Signing pipeline: `sign_manifest` applied at build/sign time; scan verifies `ManifestSignature` against `KeyRing`; unsigned → `quarantined` (never `active`). Done when a tampered/unsigned manifest is rejected at scan.
- [ ] **Q3** — Consolidate `LicenseTier` to ONE definition (NC-2). Master's target tiers are `free | professional | enterprise`; retire the `Basic/Pro` duplicates. Done when exactly one `LicenseTier` exists and the `licensing` module uses it.
- [ ] **Q4** — Wire capability `Entitlement` + `ModuleRequest::Entitlement` into `EntitlementEngine` so modules query features via the bus, not raw handles.

## 6. Technical sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| License tier | `free \| professional \| enterprise` | single def per NC-2; snake_case in DB/storage |
| Entitlement key | `snake_case` | `email_sync`, `basic_crm` |
| Feature flag | `snake_case` | `enable_crm` (matches `Capability` enum) |
| Capability | `snake_case` | `schema_provision`, `db_read`, `entitlement`, `network_fetch`, `*` (All) |
| Signature | `{ key_id, signature }` | Ed25519; `signature` = Base64(sig over canonical JSON) |
| IPC (licensing) | `snake_case` | `license_status`, `license_activate` (`licensing_*`) |
| IPC (modules) | `snake_case` | `module_ensure_active`, `module_status`, `modules_list` (`module_*`) |
| Rust types | `PascalCase` | `EntitlementEngine`, `CapabilitySet`, `ManifestSignature`, `KeyRing` |

## 7. References

- `docs/PLAN.md` (phases I, Q rows)
- `docs/MONETIZATION.md` (three-axis model, optional-module approach)
- `docs/NAMING-CONVENTION.md` §11 (licensing) + §14 NC-2 (LicenseTier conflict)
- source: `src-tauri/src/licensing/mod.rs`, `src/components/Paywall.tsx`, `src/hooks/useLicense.ts`
- sdk: `crates/modules/src/module.rs` (`Capability`, `CapabilitySet`, `Module::start`), `crates/modules/src/manifest.rs` (`sign_manifest`, `ManifestSignature`, `KeyRing`)
