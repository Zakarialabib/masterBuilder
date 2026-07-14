# Module System

Consolidated from `modularized.md` §1–§4 and the 60 manifests in
`module-manifests/`. This is the contract that Sub-project #2 turns into a real
registry/transport. The current `master` only has the **SDK crate + a stub** — see §6.

---

## 1. Why a module system

The whole point of the rebuild is to **own everything** without forking: features
ship as *modules* that plug into one core. A module is a self-contained unit with
its own tables, events, and config, that can be **activated on demand** (embedded),
run as a **separate process** (sidecar), or even **standalone** (its own Tauri app).

- **One core, many apps.** Simple Signage and SME Master are read-only reference
  repos that reuse the same core-essentials module design; they differ only in
  their app-essentials layer.
- **Cross-app reuse.** A module can declare `cross_app: true` and be shared.
- **Runtime extension.** Users can add tables/features without a code deploy (the
  dynamic-DB + block-editor story from the brief).

---

## 2. Module identification & manifest

Every module has an **id** and a **manifest**. The manifest is parsed by
`master_modules::ModuleManifest::from_json` at boot.

### Current manifest schema (what parses today)

Defined in `crates/modules/src/lib.rs` and matching the JSON files:

```rust
pub struct ModuleManifest {
    pub id: String,                 // unique, snake_case (see docs/NAMING-CONVENTION.md §2)
    pub name: String,
    pub description: Option<String>,
    pub manifest_version: u32,      // = MANIFEST_VERSION (1)
    pub version: Option<String>,    // semver
    pub classification: ModuleClassification, // default Infrastructure
    pub dependencies: Vec<Dependency>,
    pub tables: Vec<ManifestTable>,
    pub events: Vec<ManifestEvent>,
    pub config_fields: Vec<ConfigField>,
    pub always_active: bool,
}
```

> The JSON manifests also carry `feature_flags` and `tool_types` (seen in
> `db.json`, `orchestrator.json`, etc.). The struct ignores them for now —
> serde permits unknown fields. They are reserved for future classification.

### Rich schema (target for Sub-project #2, from `modularized.md` §3.3)

```jsonc
{
  "id": "signage-template-engine",
  "version": "1.4.0",
  "name": "Signage Template Engine",
  "description": "...",
  "manifest_version": 1,
  "classification": "app",
  "default_mode": "embedded",        // embedded | sidecar | standalone
  "supported_modes": ["embedded", "sidecar"],
  "dependencies": [{ "module": "db", "reason": "stores layouts", "required": true }],
  "sidecar": { "binary": "signage-engine", "port": 4455 },
  "standalone": { "binary": "signage-studio" },
  "shared_data": [{ "name": "templates", "type": "table", "scope": "global" }],
  "cross_app": true,
  "events_published": ["template:created"],
  "events_subscribed": ["media:uploaded"],
  "tables": [...], "events": [...], "config_fields": [...]
}
```

### Sub-objects

```rust
pub struct Dependency     { pub module: String, pub reason: String, pub required: bool }
pub struct ManifestTable  { pub name: String, pub description: Option<String>, pub shared: bool }
pub struct ManifestEvent  { pub name: String, pub description: Option<String>,
                            pub direction: EventDirection /* publishes | subscribes | both */ }
pub struct ConfigField    { pub key: String, pub label: String, pub field_type: ConfigFieldType,
                            pub required: bool, pub secret: bool, pub default: Option<String>,
                            pub hint: Option<String> }

pub enum ModuleClassification { Infrastructure, Optional, App }
pub enum EventDirection       { Published, Subscribed }
pub enum ConfigFieldType      { StringType, NumberType, BooleanType, SelectType, SecretType }
```

## 3. Classification

| Class | Meaning | Example | Activation |
|-------|---------|---------|------------|
| **Infrastructure** | Always-on core services | `db`, `logging`, `errors`, `orchestrator`, `state`, `bootstrap` | `always_active: true` → booted **Active** |
| **Optional** | On-demand, can be enabled/disabled | `ai`, `oauth`, `backup`, `export` | started when enabled |
| **App** | Business features for a specific app | `signage-template-engine`, `crm-deals` | per-app activation |

The stub already honours this: `db`, `logging`, `errors`, `state`, `bootstrap`,
`orchestrator` show as **Active** in the Modules page; the rest as **Registered**.

## 4. Lifecycle state machine

```
Registered ──start──▶ Starting ──ok──▶ Active ──stop──▶ Stopping ──ok──▶ Stopped
    │                     │                        ▲                       │
    │                     └────────fail──────────┴──▶ Failed              │
    └───────────────────────────────────────────────────────────────────┘ (retry/register)
```

`ModuleStatus` variants (Rust enum, surfaced to TS):
`Registered | Starting | Active | Stopping | Stopped | Failed`.

- `module_status(id)` returns the current state.
- `module_ensure_active(id)` is the only "control" command today; it returns
  `SubsystemNotFound` from the stub (real activation lands in #2).

## 5. Transport modes (the plan — not yet implemented)

| Mode | How | When to use | Pros | Cons |
|------|-----|-------------|------|------|
| **Embedded** | Compiled into host binary, called via in-process trait | Core services, latency-sensitive | Fast, simple, shared memory | Bloats host; a crash takes the host |
| **Sidecar** | Separate binary, host launches it, IPC over a local channel/port | Heavy/long-running/isolated work (engines, AI) | Isolation, can use other languages, survives host reload | More moving parts, process mgmt |
| **Standalone** | Its own Tauri binary sharing the SDK | Entirely separate surfaces (e.g. a signage player vs studio) | Full app per surface | Largest footprint |

`src-tauri/src/modules/mod.rs` currently holds only the `CapabilityGate`
(`impl ModuleTransport for CapabilityGate`) wrapping `HostTransport`; the
`ModuleTransport` trait itself is defined in `crates/modules/src/module.rs`.
The embedded path uses `master_modules`; sidecar/standalone binaries will also
depend on `master_modules` so the manifest contract is identical everywhere.

## 6. Current state vs. target

| Capability | Today | Sub-project #2 |
|------------|-------|----------------|
| Manifest format | ✅ `master_modules` struct + 60 JSONs | richer schema (modes, sidecar, cross_app) |
| Boot scan | ✅ scans `module-manifests/`, marks `always_active` | dependency-ordered activation |
| Status/info | ✅ `modules_list` / `module_status` | real start/stop transitions |
| Transport | ❌ trait only | embedded + sidecar launchers |
| Shared data | ❌ planned `modules.db` | cross-module tables/events |
| Config | ⚠️ `config_fields` in manifest, consumed by `ConfigService` | per-module config UI |

## 7. Pros / Cons of the module system

| Pros | Cons |
|------|------|
| Features are plugins, not forks → both apps share code | The registry/transport must be built before any feature module lands |
| On-demand activation saves RAM and startup time | Dependency resolution + ordered boot adds complexity |
| Sidecar/standalone isolation contains failures | Multi-process IPC is harder to debug than in-process calls |
| `master_modules` keeps the contract Tauri-free and portable | A second crate (kept minimal) to maintain |
