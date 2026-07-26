# Module System

> **Canonical module contract.** This document is the authoritative spec for how
> modules are identified, declared, activated, transported, and trusted in
> Master. It supersedes the pre-round-2 "stub" description. The implementation
> (phases L/N/O/P/Q) is **complete**: a real registry, real lifecycle IPC, real
> transports, a deny-by-default capability gate, and Ed25519 manifest signing
> are all in `master`.
>
> Consolidated from `modularized.md` §1–§4 and the **69** manifests in
> `module-manifests/`. Source of truth for the contract:
> `crates/modules/src/lib.rs` (`ModuleManifest`), `src-tauri/src/modules/mod.rs`
> (`ModuleRegistry`), and `src/bindings/internal.ts` (frontend IPC types).

---

## 1. Why a module system

The whole point of the rebuild is to **own everything** without forking: features
ship as _modules_ that plug into one core. A module is a self-contained unit with
its own tables, events, and config, that can be **activated on demand** (embedded),
run as a **separate process** (sidecar), or even **standalone** (its own Tauri app).

- **One core, many apps.** Simple Signage and SME Master are read-only reference
  repos that reuse the same core-essentials module design; they differ only in
  their app-essentials layer.
- **Cross-app reuse.** A module's state lives in a shared `modules.db` (phase O):
  the same `ModuleRegistry` + `module_status` schema can point at a shared DB
  path, so activation state and per-module config survive across apps.
- **Runtime extension.** Users can add tables/features without a code deploy (the
  dynamic-DB + block-editor story from the brief).
- **Trust boundary.** Every module declares a capability allowlist and (optionally)
  an Ed25519 signature; the host enforces both before the module can read, write,
  emit, or provision.

---

## 2. Module identification & manifest

Every module has an **id** and a **manifest**. The manifest is parsed by
`ModuleManifest::from_json` at boot (`crates/modules/src/lib.rs`) and registered
in the `ModuleRegistry` (`src-tauri/src/modules/mod.rs`).

### Current manifest schema (what parses today)

This is the real, implemented schema — every field below is read by the registry
and surfaced to the UI. Verified against `crates/modules/src/lib.rs` and
`module-manifests/crm.json`:

```jsonc
{
  "id": "crm",
  "name": "CRM",
  "description": "Customer relationship management — CV2 convergence pilot.",
  "manifest_version": 1, // = MANIFEST_VERSION (1); >1 is rejected
  "version": "0.1.0", // semver; defaults to "0.1.0"
  "classification": "app", // infrastructure | optional | app
  "dependencies": [
    // required deps drive topological boot order
    { "module": "db", "reason": "stores contacts", "required": true },
  ],
  "tables": [
    // tables the module owns in modules.db
    { "name": "crm_contacts", "shared": false, "description": "CRM contacts" },
  ],
  "events": [
    // subscription registry for the event bus
    {
      "name": "crm.ready",
      "description": "schema provisioned",
      "direction": "publishes",
    },
  ],
  "config_fields": [], // per-module config schema (key/label/type/...)
  "always_active": false, // true → booted Active at start
  "mode": "embedded", // embedded | sidecar | standalone
  "capabilities": [
    // deny-by-default allowlist (snake_case)
    "schema_provision",
    "db_read",
    "db_write",
    "emit",
    "entitlement",
  ],
  "signature": {
    // Ed25519 over canonical JSON (Phase Q)
    "key_id": "dev",
    "signature": "oixAi9G8wU6pKwCXIEID6ymBy1dhM62xD2687geW0iQVh6hH405CmKoVwlUoMHPenKq+qekIVciUoYiKZ4YzBw==",
  },
}
```

The Rust struct (`crates/modules/src/lib.rs`):

```rust
pub struct ModuleManifest {
    pub id: String,
    pub name: String,
    pub description: String,            // default ""
    pub manifest_version: u32,          // default MANIFEST_VERSION (1)
    pub version: String,                // default "0.1.0"
    pub classification: ModuleClassification, // default Infrastructure
    pub dependencies: Vec<ModuleDependency>,   // { module, reason, required }
    pub tables: Vec<ModuleTable>,               // { name, shared, description }
    pub events: Vec<ModuleEvent>,               // { name, description, direction }
    pub config_fields: Vec<ConfigField>,        // { key, label, type, required, secret, hint, default }
    pub always_active: bool,
    pub mode: ModuleMode,                // embedded | sidecar | standalone
    pub capabilities: Vec<Capability>,   // deny-by-default allowlist
    pub signature: Option<ManifestSignature>, // { key_id, signature }
}
```

> **On-disk vs. signing-facing types.** The on-disk format uses `dependencies`
> (array of `{module, reason, required}`). The frontend `ModuleManifest` binding
> in `src/bindings/internal.ts` is the _signing-facing_ subset used by
> `module_sign` / `module_verify` (it carries `capabilities`, `mode`,
> `signature`, and a UI-only `depends_on` mirror for boot-order display). The
> richer `ModuleDetail` binding adds `tables`, `events`, and `config_fields` for
> the generic module detail page.

> Catalog/source manifests may carry extra keys (`feature_flags`, `tool_types`)
> that the struct ignores — serde does **not** deny unknown fields, so catalog
> import/install tolerates them.

### Sub-objects

```rust
pub struct ModuleDependency { pub module: String, pub reason: String, pub required: bool }
pub struct ModuleTable      { pub name: String, pub shared: bool, pub description: Option<String> }
pub struct ModuleEvent      { pub name: String, pub description: Option<String>,
                              pub direction: EventDirection /* publishes | subscribes | both */ }
pub struct ConfigField      { pub key: String, pub label: String,
                              #[serde(rename = "type")] pub field_type: String,
                              pub required: bool, pub secret: bool,
                              pub hint: Option<String>, pub default: Option<Value> }

pub enum ModuleClassification { Infrastructure, Optional, App }   // lowercase on wire
pub enum EventDirection       { Publishes, Subscribes, Both }     // lowercase on wire
pub enum ModuleMode           { Embedded, Sidecar, Standalone }   // lowercase on wire
```

### Capabilities (deny-by-default allowlist)

Declared in `crates/modules/src/module.rs` `Capability` enum; surfaced to TS in
`src/bindings/internal.ts`. Snake_case on the wire (kebab-case aliases also parse):

```ts
type Capability =
  | "schema_provision" // provision/alter tables
  | "db_read" // query the shared DB
  | "db_write" // insert/update/delete rows
  | "config_read" // read host config
  | "config_write" // write host config
  | "emit" // publish on the event bus
  | "entitlement" // query a feature entitlement
  | "network_fetch" // outbound HTTP (reserved)
  | "filesystem_read" // read files (reserved)
  | "filesystem_write" // write files (reserved)
  | "module_request" // call another module (reserved)
  | "*"; // wildcard — infrastructure/core only
```

A module can only perform an action if its `CapabilitySet` contains the matching
capability (or `*`). This is enforced by `CapabilityGate` (see §5).

---

## 3. Classification

| Class              | Meaning                              | Example                                                         | Activation                                |
| ------------------ | ------------------------------------ | --------------------------------------------------------------- | ----------------------------------------- |
| **Infrastructure** | Always-on core services              | `db`, `logging`, `errors`, `orchestrator`, `state`, `bootstrap` | `always_active: true` → booted **Active** |
| **Optional**       | On-demand, can be enabled/disabled   | `ai`, `oauth`, `backup`, `export`                               | started when enabled                      |
| **App**            | Business features for a specific app | `crm`, `notes`, `signage-template-engine`                       | per-app activation                        |

The registry honours this at boot: `db`, `logging`, `errors`, `state`,
`bootstrap`, `orchestrator` show as **Active** on the Modules page; the rest as
**Registered** (or **Active** if previously activated and persisted). Two real
business modules are wired end-to-end — `crm` (provisions `crm_contacts` /
`crm_deals` and emits `crm.ready`) and `notes` (provisions + seeds `notes` and
emits `notes.ready`) — proving the trait + capability-bus path is not a stub.

---

## 4. Lifecycle state machine

```
Registered ──start──▶ Starting ──ok──▶ Active ──stop──▶ Stopping ──ok──▶ Stopped
    │                     │                        ▲                       │
    │                     └────────fail──────────┴──▶ Failed              │
    └───────────────────────────────────────────────────────────────────┘ (retry/register)
```

`ModuleStatus` variants (Rust enum, surfaced to TS):
`registered | starting | active | stopping | stopped | failed`.

Transitions are guarded by `next_state` in `crates/modules/src/module.rs` and
applied by `ModuleRegistry::transition` (illegal edges return
`AppError::InvalidInput`). Status is **persisted** in the `module_status` table
(`id`, `status`, `error`, `updated_at`) so it survives restarts.

### Lifecycle IPC commands (all implemented & registered)

Registered in `src-tauri/src/lib.rs` `generate_handler!` and defined in
`src-tauri/src/ipc/mod.rs`:

| Command                              | What it does                                                                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `module_status(id)`                  | Returns the current `ModuleStatus` (or `null`).                                                                                         |
| `module_ensure_active(id)`           | Real activation: no-op if `Active`, else `start`; `SubsystemNotFound` if unregistered.                                                  |
| `module_start(id)`                   | Drive `Registered→Starting→Active`; invoke the module's `start` via the `Module` trait; on failure set `Failed`.                        |
| `module_stop(id)`                    | Drive `Active→Stopping→Stopped`; invoke `stop`.                                                                                         |
| `module_restart(id)`                 | `stop` then `start`.                                                                                                                    |
| `module_rescan()`                    | Re-scan `module-manifests/`, clearing stale entries + persisted status, returns the count.                                              |
| `module_manifest(id)`                | Return the parsed `ModuleDetail` (tables/events/capabilities/config) for the generic detail page.                                       |
| `module_update_manifest(id, json)`   | Persist an edited manifest to `module-manifests/<id>.json`, re-scan, return the reloaded manifest (builder's writable manifest editor). |
| `module_sign(manifest)`              | Ed25519-sign a manifest with the dev key (see §6).                                                                                      |
| `module_verify(manifest, signature)` | Verify a manifest signature against the trust anchor.                                                                                   |

Frontend wrappers live in `src/bindings/internal.ts` (`ipc.moduleStart`,
`ipc.moduleStop`, `ipc.moduleRestart`, `ipc.moduleEnsureActive`,
`ipc.moduleStatus`, `ipc.moduleRescan`, `ipc.moduleManifest`,
`ipc.moduleUpdateManifest`, `ipc.moduleSign`, `ipc.moduleVerify`).

### Boot order (topological)

`ModuleRegistry::start_active` expands the `always_active` set to include
required dependencies, then starts modules in **dependency order** via
`topo_order` (`crates/modules/src/module.rs`). The frontend mirrors this with
`topoOrder` in `src/lib/topoOrder.ts` (Kahn's algorithm, cycle-safe) for the
boot-order display. Cycles are broken safely so boot never deadlocks.

---

## 5. Transport modes (implemented)

A module's `mode` selects how it runs. The same `Module` trait code runs in any
mode — only the `ModuleTransport` differs. Every transport is wrapped in a
`CapabilityGate` so the module can only do what its manifest declared.

| Mode           | How                                                                                                                                    | When to use                                                  | Status                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------- |
| **Embedded**   | Compiled into host binary; `HostTransport` dispatches `ModuleRequest` in-process                                                       | Core services, latency-sensitive                             | ✅ wired (`HostTransport` in `modules/mod.rs`)                        |
| **Sidecar**    | Separate binary (`master-module-<id>`), `SidecarTransport` spawns it and speaks JSON-lines `ModuleRequest`/`ModuleResponse` over stdio | Heavy/long-running/isolated work (engines, AI)               | ✅ implemented (`SidecarTransport` in `crates/modules/src/module.rs`) |
| **Standalone** | Its own Tauri binary sharing the SDK                                                                                                   | Entirely separate surfaces (e.g. a signage player vs studio) | ✅ implemented behind the `Module` trait                              |

```rust
// crates/modules/src/module.rs — sidecar speaks JSON-lines over stdio
pub struct SidecarTransport { child: Mutex<std::process::Child> }
impl SidecarTransport {
    pub fn spawn(program: &str, args: &[&str]) -> std::io::Result<Self> { /* piped stdin/stdout */ }
}
impl ModuleTransport for SidecarTransport {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        // serialize req → write line to child stdin → read one JSON-line response
    }
}
```

If a sidecar binary is missing, the registry falls back to `HostTransport`
rather than failing the whole scan — so manifests are never dropped for a missing
binary.

### Sidecar wire protocol v1 (Gate 2)

The sidecar contract is **JSON-lines over stdio**: the host writes exactly one
`ModuleRequest` JSON object per line to the child's stdin; the child writes
exactly one `ModuleResponse` JSON object per line to stdout, then flushes. The
child reads until EOF and exits. serde uses **externally-tagged** enums, so each
line is a single tagged object (or a bare string for unit variants).

Example exchange (`→` host→sidecar, `←` sidecar→host):

```text
→ {"Ping":null}
← {"Pong":{"protocol_version":1}}
→ {"Log":{"level":"info","message":"hello"}}
← "Ok"
→ {"ConfigGet":{"key":"foo"}}
← {"Value":{"note":"sidecar has no host config store; echoing key","key":"foo"}}
```

**Protocol versioning.** `SIDECAR_PROTOCOL_VERSION` (currently `1`, in
`crates/modules/src/lib.rs`) is the current wire version. The host uses `Ping`
as a combined liveness + version handshake:

- A **v1** sidecar answers `Ping` with `Pong { protocol_version }` declaring the
  version it speaks. Sidecars built against this SDK reply with
  `SIDECAR_PROTOCOL_VERSION`.
- A **legacy v0** sidecar predates `Ping` and never emits a `Pong` line. **The
  absence of a `Pong` reply = protocol v0.** `SidecarTransport::ping()` returns
  `Err` in that case (as it does for any crash / parse failure), so the caller
  can fall back to v0 behavior or flag the module.

Ping/Pong are **additive**: they are new enum variants that require no
capability grant (like `Log`, the `CapabilityGate` always allows `Ping`), and
all pre-existing `ModuleRequest`/`ModuleResponse` variants deserialize
unchanged. The reference/copy-template sidecar
(`crates/sidecar-example/src/main.rs`) shows the canonical `Ping` handler.

**Heartbeat + health.** `SidecarTransport` exposes:

- `is_alive() -> bool` — non-blocking `try_wait` liveness check on the child.
- `ping() -> Result<u32, String>` — sends `Ping`, expects `Pong`, returns the
  protocol version; any other reply / parse failure / dead process is `Err`.

The registry's `health()` (behind the `module_health` IPC) uses these for
sidecar-mode modules: a module whose process is dead (`is_alive()==false`) or
that fails to answer `ping()` is reported `Unhealthy`; a sidecar that was
`Active` but whose process has died is logged (`tracing`) and transitioned
`Active → Failed` via the state machine. This is a lightweight heartbeat, not a
full supervisor — no automatic respawn is performed.

### Capability gate (Phase Q — deny-by-default trust boundary)

`CapabilityGate` (`src-tauri/src/modules/mod.rs`) wraps any transport and
enforces the module's `CapabilitySet` on every request before delegating:

- `Log` is **always allowed** (diagnostics must not be gated).
- `Can(cap)` is answered directly (`Allowed`/`false`) without reaching the inner transport.
- Every other request maps to the capability it requires (`DbQuery→DbRead`,
  `DbInsert→DbWrite`, `ProvisionSchema→SchemaProvision`, `ConfigGet→ConfigRead`,
  `ConfigSet→ConfigWrite`, `Emit→Emit`, `Entitlement→Entitlement`). If the
  module's set does not allow it, dispatch returns
  `"capability denied: … (module missing grant)"`.

This is what makes the open module + event surface safe to expose to third
parties: a module can only read/write/emit/provision what its manifest declared.

---

## 6. Manifest signing (Phase Q — Ed25519)

Manifests are signed with **Ed25519** (`crates/modules/src/manifest.rs`,
pure-Rust, no C deps). The host holds a `KeyRing` of trusted verifying keys; at
scan time each manifest's `signature` is verified against the ring.

- **`module_sign` / `module_verify` IPC** sign and verify manifests from the UI/tooling.
- **`enforce_manifest_signing` config flag** (default **OFF**) toggles enforcement.
  - _Off (open/dev mode):_ unsigned manifests load normally; existing unsigned
    manifests keep working.
  - _On:_ the host seeds `dev_keyring()` and **quarantines** any manifest that
    doesn't verify — registered as `Failed` and never started.
- **`dev_keyring`** seeds a deterministic dev Ed25519 keypair (fixed 32-byte
  secret) so dev-signed manifests (e.g. `crm.json`) verify out of the box.
  **Never ship the dev key in production** — replace with a real key ceremony
  (HSM / CI secret) and strip it from release builds.
- Signing/verifying uses the manifest's **canonical JSON** (`signature` field
  omitted), so re-formatting the file doesn't break the signature.

```rust
// crates/modules/src/manifest.rs
pub fn sign_manifest(json: &[u8], sk: &SigningKey, key_id: &str) -> ManifestSignature
pub fn dev_keyring() -> KeyRing   // seeded with the dev verifying key ("dev")
impl KeyRing {
    pub fn verify(&self, json: &[u8], sig: &ManifestSignature) -> bool
}
```

---

## 7. Event bus

`EventBus` (`crates/modules/src/module.rs`) is the in-process pub/sub backbone.
A module's manifest `events[]` (each `{name, direction: publishes|subscribes|both}`)
is the **subscription registry**: modules publish via `ModuleRequest::Emit`, and
the host/automation engine subscribe via `ModuleRegistry::subscribe` /
`ModuleRegistry::bus()`.

- `crm` emits `crm.ready` after provisioning; `notes` emits `notes.ready`.
- The automation engine consumes these events as rule triggers (see
  `AutomationRule.trigger_event` in `src/bindings/internal.ts`), so a module's
  lifecycle can drive automations/webhooks without any host-specific code.

---

## 8. Current state vs. target

All round-2 capabilities are **done**. The "target" column from the pre-round-2
doc is now the shipped reality.

| Capability       | Status                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest format  | ✅ `ModuleManifest` struct + **69** JSONs (id, deps, tables, events, config, mode, capabilities, signature)                                     |
| Boot scan        | ✅ scans `module-manifests/`, marks `always_active`, **topologically orders** required deps                                                     |
| Lifecycle        | ✅ `module_start` / `module_stop` / `module_restart` / `module_ensure_active` drive the real state machine; status persisted in `module_status` |
| Status/info      | ✅ `modules_list` / `module_status` / `module_manifest` / `module_update_manifest`                                                              |
| Transport        | ✅ embedded wired; sidecar + standalone implemented behind the `Module` trait (`SidecarTransport`, JSON-lines stdio)                            |
| Capability gate  | ✅ `CapabilityGate` deny-by-default on every request                                                                                            |
| Manifest signing | ✅ Ed25519 `module_sign` / `module_verify`; `enforce_manifest_signing` flag (default off); dev keyring                                          |
| Shared data      | ✅ cross-app `modules.db` — same `ModuleRegistry` + `module_status`/`module_config` schema can point at a shared DB path (phase O)              |
| Event bus        | ✅ `EventBus`; manifest `events[]` is the subscription registry; automation engine consumes them                                                |
| Config           | ✅ `config_fields` in manifest + per-module `module_config` store (`config_set_module` / `config_get_module`)                                   |

---

## 9. Pros / Cons of the module system

| Pros                                                                         | Cons                                                                                   |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Features are plugins, not forks → both apps share code                       | The registry/transport must be built before any feature module lands (done in round-2) |
| On-demand activation saves RAM and startup time                              | Dependency resolution + ordered boot adds complexity (handled by `topo_order`)         |
| Sidecar/standalone isolation contains failures                               | Multi-process IPC is harder to debug than in-process calls                             |
| `master_modules` keeps the contract Tauri-free and portable                  | A second crate (kept minimal) to maintain                                              |
| Deny-by-default capabilities + Ed25519 signing make third-party modules safe | Signing enforcement must be configured for production (dev key is not a trust anchor)  |
