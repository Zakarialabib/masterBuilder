# Spec — Module system

> Component: `master-modules` SDK + `src-tauri/src/modules` host + `src/routes/Modules.tsx` UI.
> One core, many apps: features ship as _modules_ that plug into a single Tauri core.
> Status note: phases C/G/L/Q are **shipped** (C,G,L per §13–§25; Q capability enforcement + Ed25519 signing per §30).

---

## 1. Overview

- **One-line purpose:** A module system where a module is _behavior_ (a Rust trait), not just metadata, running embedded, sidecar, or standalone behind one `Module` trait.
- **Why it exists:** To own every feature without forking — Master provides a single core that sibling reference apps (Simple-Signage, SME-Master) also model, differing only in their app layer (`docs/MODULE-SYSTEM.md` §1). Phase L/§4 of `PLAN.md` delivers the runtime seam.
- **Layer:** core SDK (`crates/modules`) + host registry (`src-tauri/src/modules`) + module UI (`src/routes/Modules.tsx`).

## 2. Scope

**In scope**

- Manifest-driven discovery (`module-manifests/<id>.json`) and type-safe registry.
- The `Module` trait + capability bus (`ModuleContext`/`ModuleRequest`) + `EventBus`.
- Lifecycle state machine (`next_state`) with a persisted `module_status` table.
- Phase Q trust boundary: `CapabilityGate` (deny-by-default) + Ed25519 `signature`.

**Out of scope** (locked per `PLAN.md §5`)

- Dependency-ordered boot (topological sort) — next (Q).
- Real sidecar/standalone binaries (`master-module-<id>`) — transport typed, binaries TBD.
- Per-module config UI / cross-app shared data (`modules.db`) — planned later.

## 3. Status & checklist

> Status: `done` for phases C (scan+registry+UI), G (lifecycle+persisted status), L (trait+capability-bus+state-machine+EventBus), and **Q** (capability enforcement + Ed25519 signing, shipped §30). `next` only for dependency-ordered activation + signing-by-default enforcement toggle.

- [x] Manifest scan + type-safe registry — `src-tauri/src/modules/mod.rs:217` (`ModuleRegistry::scan`)
- [x] UI lists scanned modules — `src/routes/Modules.tsx:55` (`useModules`)
- [x] Lifecycle state machine + persisted `module_status` — `crates/modules/src/module.rs:284` (`next_state`), `src-tauri/src/modules/mod.rs:27` (DDL)
- [x] `Module` trait (sync `id`/`start`/`stop`) — `crates/modules/src/module.rs:177`
- [x] Capability bus + `CapabilitySet` deny-by-default — `crates/modules/src/module.rs:53`
- [x] `CapabilityGate` enforcement in host — `src-tauri/src/modules/mod.rs:118`
- [x] `EventBus` + cross-cutting `EventHandler` — `crates/modules/src/module.rs:199`
- [x] CRM pilot provisions schema via capability bus — `src-tauri/src/modules/mod.rs:466` (`CrmModule`)
- [x] Ed25519 sign/verify commands — `src-tauri/src/ipc/mod.rs:307` (`module_sign`, `module_verify`)
- [x] Phase Q signing + capability enforcement shipped (§30): `enforce_manifest_signing` flag + quarantine unsigned at scan (`src-tauri/src/modules/mod.rs:240`); `CapabilityGate` + Ed25519 `KeyRing` live.
- [ ] Dependency-ordered activation (topological sort over `dependencies`) — `crates/modules/src/lib.rs:84`

## 4. Architecture & contract

A module is identified by `id` (`snake_case`, equals the manifest file stem) in
`module-manifests/<id>.json` (`docs/NAMING-CONVENTION.md` §2). The SDK parses it
with `ModuleManifest::from_json` (`crates/modules/src/lib.rs:157`), rejecting an
incompatible `manifest_version`. Discovery is a JSON directory scan, **not**
`inventory` — see `ModuleRegistry::scan` (`src-tauri/src/modules/mod.rs:217`).

Classification (`infrastructure`/`optional`/`app`) sets lifecycle defaults;
`mode` (`embedded`/`sidecar`/`standalone`) picks the `ModuleTransport`.

```rust
// crates/modules/src/module.rs — the seam (synchronous, not async_trait)
pub trait Module: Send + Sync {
    fn id(&self) -> &str;
    fn start(&self, ctx: &ModuleContext) -> Result<(), String>;
    fn stop(&self, ctx: &ModuleContext) -> Result<(), String>;
}
```

The host gives each module a `ModuleContext` (capability bus). Modules never get
raw DB/Tauri handles — they call `ctx.request(ModuleRequest::...)`; `HostTransport`
(`src-tauri/src/modules/mod.rs:44`) turns requests into host service calls, wrapped
by `CapabilityGate` (`mod.rs:118`) which denies unknown capabilities. Sidecar binaries
speak the identical contract over JSON-lines via `SidecarTransport`
(`crates/modules/src/module.rs:332`).

```rust
// Deny-by-default capability set (snake_case serde)
pub enum Capability { SchemaProvision, DbRead, DbWrite, Emit,
    Entitlement, NetworkFetch, /* … */ #[serde(rename = "*")] All }
pub struct CapabilitySet { /* allows(cap) => grant_all || caps.contains(cap) */ }
```

State machine (`next_state`, `crates/modules/src/module.rs:284`) allows only:
`Registered→Starting→Active→Stopping→Stopped`, `Starting→Failed`, `Stopping→Failed`,
`Stopped/Failed→Starting`, `Registered→Stop` (already stopped). `ModuleStatus`
variants: `Registered|Starting|Active|Stopping|Stopped|Failed`. `EventBus` delivers
in-process (`subscribe`/`publish`) and fans every event to registered `EventHandler`s
(webhooks/automation/audit) — `crates/modules/src/module.rs:193`.

## 5. Todo (next)

- [ ] **Q1** — Signing enforcement: flip `enforce_manifest_signing` on; seed a real
      `KeyRing` in `ModuleRegistry::new` (`mod.rs:192`); signed/untrusted manifests must be
      quarantined (`ModuleStatus::Failed`) at `scan` — done when unsigned manifests never start.
- [ ] **Q2** — Quarantine surfaced in UI: `Modules.tsx` already renders `m.signed` (`:192`)
      and `m.status`; confirm a `failed`/`quarantined` state is distinguishable in `statusColor`.
- [ ] **Q3** — Dependency-ordered boot: topological sort over `ModuleManifest::dependencies`
      (`lib.rs:84`) so required modules activate before dependents; done when `ensure_active`
      fails fast if a dependency is `Registered`.

## 6. Technical sheet

| Kind          | Name (convention)                      | Notes                                                                                                                                                                 |
| ------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module id     | `snake_case`                           | `module-manifests/<id>.json` (e.g. `crm.json` → id `crm`)                                                                                                             |
| Manifest file | `module-manifests/<id>.json`           | 69 manifests; `id` == file stem (`NAMING-CONVENTION.md` §2)                                                                                                           |
| IPC commands  | `snake_case` `<domain>_<verb>`         | `modules_list`, `module_status`, `module_ensure_active`, `module_start`, `module_stop`, `module_restart`, `module_sign`, `module_verify` (`src-tauri/src/ipc/mod.rs`) |
| Capabilities  | `snake_case` enum                      | `schema_provision`, `db_read`, `db_write`, `emit`, `entitlement`, `network_fetch`, `*` (`Capability`, `module.rs:22`)                                                 |
| Tables        | `snake_case` plural, `<mod>_`-prefixed | `crm_contacts`, `crm_deals`; framework table `module_status` (`mod.rs:27`)                                                                                            |
| Events        | `domain.event`                         | `crm.ready`, `contact.created` (declared in manifest `events[]`, `NAMING-CONVENTION.md` §5)                                                                           |
| Rust types    | `PascalCase`                           | `Module`, `ModuleContext`, `ModuleRequest`, `CapabilitySet`, `EventBus`, `SidecarTransport`                                                                           |
| Rust fns      | `snake_case`                           | `next_state`, `module_ensure_active`, `from_json`                                                                                                                     |
| Signing       | Ed25519 over canonical bytes           | `ManifestSignature { key_id, signature }`; verify via `KeyRing` (`manifest.rs`)                                                                                       |

## 7. References

- `docs/PLAN.md` (phases C / G / L = done, Q = next)
- `docs/NAMING-CONVENTION.md` §2/§3/§4/§5/§6 (identifiers)
- `docs/MODULE-SYSTEM.md` (rationale + manifest schema)
- SDK: `crates/modules/src/lib.rs`, `crates/modules/src/module.rs`
- Host: `src-tauri/src/modules/mod.rs`, `src-tauri/src/ipc/mod.rs`
- Example manifest: `module-manifests/crm.json`
- UI: `src/routes/Modules.tsx`
