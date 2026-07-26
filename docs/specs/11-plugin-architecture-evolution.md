# Spec — Plugin Architecture Evolution (crate SDK · sidecar · WASM-ready · marketplace)

> **Status:** `next` (planning approved-gate doc — no code changed yet)
> **Author:** agent (per Zakaria directive, 2026-07-26)
> **Reference pattern source (READ-ONLY per DECISIONS §51):**
> `/c/laragon/www/Simple-Signage/docs/01-ARCHITECTURE/15-plugin-extensibility.md`
> We adopt the *patterns* (four plugin architectures, block-by-block migration,
> event contracts, signing gate) — we never port SignSync code into Master.
>
> This spec is written to be **agent-readable**: every claim names a real file.
> An agent picking up a gate below should read the listed files FIRST, then
> execute only inside the listed owned-file set (docs/AGENTS.md §3 ownership).

---

## 1. Overview

- **One-line purpose:** evolve Master's existing module system into a full
  plugin platform — compile-time crates, sidecar processes, (later) WASM and
  frontend-only bundles — without breaking any current surface.
- **Why it exists:** SignSync proved the four-architecture plugin model works
  (SDK crate + WASM host + sidecar + signing, `cargo check --workspace` green).
  Master already has 80% of the primitives (see §4 inventory); this spec closes
  the gap as an *evolution*, block-by-block, app shippable after every gate.
- **Layer:** core + sdk + module.

## 2. Scope

**In scope**
- Promote `crates/modules` (master-modules) to the formal plugin SDK contract:
  lifecycle (`init/start/stop/health_check`), event bus, capability gate.
- Formalize the sidecar contract already proven by `crates/sidecar-example`
  (JSON-lines `ModuleRequest`/`ModuleResponse`) into a documented, versioned
  protocol with ping/heartbeat + crash-restart.
- Crate-per-plugin convention under `crates/plugin-<name>/` with Cargo
  feature gating in `src-tauri/Cargo.toml`.
- Manifest evolution: `module-manifests/*.json` gains plugin fields
  (architecture, events emitted/consumed, protocol_version) — additive only.
- Ed25519 signing gate reuse (`crates/modules/src/manifest.rs` already has
  `KeyRing`, `ManifestSignature`, `sign_manifest`).
- Marketplace/catalog hookup via existing `src-tauri/src/catalog.rs` +
  `catalog/*.json`.

**Out of scope (this spec)**
- WASM host implementation (documented as a future gate; SignSync Block 5 is
  the pattern reference, not code to copy).
- Frontend-only React plugin bundles (runtime-loaded JS) — Master's widget
  needs are covered by the block editor for now.
- Porting ANY code from Simple-Signage or smeMaster (§51 stands).

## 3. Status & checklist (inventory — what Master ALREADY has)

Code-verified 2026-07-26:

- [x] Tauri-free module SDK crate — `crates/modules/src/lib.rs`
      (`ModuleManifest`, `ModuleClassification`, `ModuleMode::{Embedded,Sidecar,Standalone}`)
- [x] Module trait + transports — `crates/modules/src/module.rs`
      (`Module`, `ModuleTransport`, `SidecarTransport`, `EventBus`, `Capability`,
      `CapabilitySet`, `Transition`/`next_state`, `topo_order`)
- [x] Working reference sidecar — `crates/sidecar-example/src/main.rs`
      (JSON-lines protocol, capability-honest refusals, manifest
      `module-manifests/sidecar_demo.json` with `mode: "sidecar"`)
- [x] Manifest signing — `crates/modules/src/manifest.rs` (Ed25519, dev keyring),
      docs at `docs/modules/module-signing.md`
- [x] Registry with real lifecycle + capability gate —
      `src-tauri/src/modules/` (scans `module-manifests/`, start/stop, `CapabilityGate`)
- [x] RBAC capability gating on all IPC (commit 732b733) — `src-tauri/src/rbac/`
- [x] Typed frontend event bus — `src/lib/bus.ts`; Rust events per
      `docs/modules/automation.md` (Phase S EventBus fan-out)
- [x] Catalog/marketplace primitive — `src-tauri/src/catalog.rs`, `catalog/*.json`,
      `src/routes/Catalog.tsx`
- [x] 69 manifests as discovery corpus — `module-manifests/*.json`
- [x] Gate 1..5 below — the actual evolution work (N1-N5 complete; see §5).

## 4. Architecture & contract (the evolution, gated)

Gate model per Zakaria convention: approved sequence, execute gate-by-gate,
each gate ends green on the verification block (§ below) before the next.

### Gate 0 — Doc + contract freeze (THIS SPEC) — 0 code risk
- This file lands; `docs/INDEX.md` row added.
- Decision recorded in `docs/DECISIONS.md` (next §number) by orchestrator at
  first code gate.

### Gate 1 — SDK lifecycle parity (crate: `crates/modules`) — low risk, high ROI
Pattern ref: SignSync spec §2.1 "compile-time plugin" + §4.1 Service trait.
- Extend `crates/modules/src/module.rs` `Module` trait (or add a `Service`
  super-trait) with async `init/start/stop/health_check` + `is_critical()`.
  Keep existing methods; default-impl new ones so all current impls compile
  unchanged (non-breaking rule).
- Add `HealthStatus` enum to `crates/modules/src/lib.rs`.
- Host: `src-tauri/src/modules/` registry calls `health_check` and surfaces it
  via existing health IPC (Dashboard health cards, `docs/ARCHITECTURE.md §4`).
- Owned files: `crates/modules/src/*`, `src-tauri/src/modules/*`,
  `src-tauri/src/ipc/mod.rs` (serialized — AGENTS.md §4), `src/bindings/internal.ts`.
- Done when: `cargo check` green, existing modules unmodified still register,
  health IPC returns per-module status.

### Gate 2 — Sidecar contract v1 (versioned protocol) — low risk
Pattern ref: SignSync spec §2.3 (ping/pong heartbeat, NDJSON streaming, crash-restart).
- Add `protocol_version: u32` to `ModuleRequest` handshake (first line) —
  additive; absent = v0 (current behavior).
- Add `ModuleRequest::Ping` / `ModuleResponse::Pong` variants in
  `crates/modules/src/module.rs`; host `SidecarTransport` sends ping every 15s,
  restarts on 2 missed pongs, logs via `src-tauri/src/logging.rs` ring buffer.
- Update `crates/sidecar-example/src/main.rs` to answer Ping and to serve as
  THE copy-template for new sidecars.
- Docs: extend `docs/modules/module-system.md` §transports with the exact
  wire format (copy the JSON-lines examples from the sidecar-example header).
- Done when: `cargo test -p master-modules` green + a manual
  `sidecar_demo` start/kill/auto-restart observed in logs.

### Gate 3 — `crates/plugin-<name>/` convention + feature gating — medium
Pattern ref: SignSync spec §2.1 crate contract + §10 scaffolding (Option B copy).
- Create first real extracted plugin crate: `crates/plugin-notes/` (notes is
  the simplest manifest with an existing catalog entry `catalog/notes.json`).
  It depends ONLY on `master-modules` (no Tauri) unless embedded-mode needs it.
- `Cargo.toml` (workspace root): add member; `src-tauri/Cargo.toml`: optional
  dep + `feature = "plugin-notes"` (default ON so nothing breaks).
- `src-tauri/src/lib.rs`: `#[cfg(feature = "plugin-notes")]` registration block.
- Naming per `docs/NAMING-CONVENTION.md`: crate `plugin-<kebab>`, module id
  `snake_case`, tables `<mod>_` prefixed.
- Scaffold doc: add "copy plugin-notes and rename" recipe to
  `docs/DEVELOPER-GUIDE.md` (mirrors SignSync §10 Option B; no CLI magic yet —
  optional later: extend `scripts/master-make.mjs` with `make plugin <name>`).
- Done when: build green with feature on AND off
  (`cargo check --no-default-features --features <minimal-set>`), module still
  appears in `/modules` UI via its manifest.

### Gate 4 — Manifest evolution (additive fields) — low risk
- Extend manifest schema (Rust: `crates/modules/src/lib.rs` /
  `manifest.rs`; TS: `src/lib/manifest.ts` zod schema) with OPTIONAL fields:
  `architecture: "embedded" | "sidecar" | "wasm" | "frontend"` (defaults from
  existing `mode`), `events: { emits: [], consumes: [] }`,
  `protocol_version`. `MANIFEST_VERSION` stays 1 (additive = non-breaking).
- Backfill only manifests we touch (start: `sidecar_demo.json`, `notes.json`).
- Registry surfaces the fields; `docs/modules/module-contract.md` updated.
- Done when: zod + serde both accept old AND new manifests; `npx vitest run`
  green on manifest tests.

### Gate 5 — Signing + catalog install path (marketplace-ready) — medium
Pattern ref: SignSync Block 7 (signing done, marketplace UI deferred there too).
- Enforce: catalog-installed manifests MUST carry a valid `ManifestSignature`
  (dev keyring accepted in dev-mode, `useUi.devMode`).
- `src-tauri/src/catalog.rs`: verify on `catalog_fetch`/install; reject +
  notify via `src/stores/notifications.ts` toast path.
- Docs: `docs/modules/module-signing.md` gains the install-flow section.
- Done when: unsigned catalog entry is rejected with a visible toast; signed
  `catalog/notes.json` installs.

### Future gates (documented, not scheduled)
- Gate 6 — WASM host (pattern: SignSync Block 5, wasmtime, sandboxed
  transforms). New crate `crates/wasm-host/`, only after a concrete use case.
- Gate 7 — Frontend-only plugin bundles + marketplace UI.

## 5. Todo (next)

- [x] **N1 (Gate 1)** — lifecycle parity in `crates/modules`; health IPC shows
      per-module `HealthStatus` — `crates/modules/src/{lib.rs,module.rs}`,
      `src-tauri/src/modules/mod.rs`.
- [x] **N2 (Gate 2)** — sidecar protocol v1 (ping/heartbeat/restart) —
      `crates/modules/src/module.rs` (`Ping`/`Pong`, `protocol_version`),
      `crates/sidecar-example/src/main.rs`.
- [x] **N3 (Gate 3)** — `crates/plugin-notes` extraction + feature gate —
      `crates/plugin-notes/`, `src-tauri/Cargo.toml` (`feature = "plugin-notes"`).
- [x] **N4 (Gate 4)** — additive manifest fields (Rust serde + TS zod) —
      `crates/modules/src/lib.rs` (`architecture`/`events`/`protocol_version`),
      `src/lib/manifest.ts`.
- [x] **N5 (Gate 5)** — signature-enforced catalog install; unsigned install is
      rejected with a toast — `src-tauri/src/catalog.rs`
      (`verify_catalog_manifest` + `install_manifest`), signed `catalog/notes.json`,
      `crates/modules/examples/sign_manifest_dev.rs`, `docs/modules/module-signing.md §9`.

## 6. Technical sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Plugin crate | `crates/plugin-<kebab>` | depends on `master-modules` only (no Tauri) |
| Cargo feature | `plugin-<kebab>` in `src-tauri/Cargo.toml` | default = on (non-breaking) |
| Module id | `snake_case` | `module-manifests/<id>.json` |
| Sidecar binary | `master-module-<id>` | launched by `SidecarTransport` |
| Wire protocol | JSON lines, `ModuleRequest`/`ModuleResponse` | `protocol_version` handshake, v0 = legacy |
| Events | `domain.event` | manifest `events.emits[]` / `events.consumes[]` |
| Signing | Ed25519 `ManifestSignature` | `crates/modules/src/manifest.rs` |
| Health | `HealthStatus::{Healthy,Degraded,Unhealthy}` | surfaced on Dashboard |

### Verification block (every gate, per docs/AGENTS.md §2)

```
npx tsc --noEmit -p tsconfig.json
npx vitest run
npx vite build
cargo check --workspace      # + cargo test -p master-modules when Rust touched
```

## 7. References (agent reading list, in order)

1. `docs/ARCHITECTURE.md` — workspace layout, boot sequence, core concerns table
2. `docs/AGENTS.md` — ownership map (§3), serialized IPC rule (§4), gate (§2)
3. `docs/modules/module-system.md` + `docs/modules/module-contract.md` — current contract
4. `docs/modules/module-signing.md` — Ed25519 signing (Gate 5 base)
5. `crates/modules/src/{lib.rs,module.rs,manifest.rs}` — the SDK source of truth
6. `crates/sidecar-example/src/main.rs` — sidecar wire protocol reference impl
7. `src-tauri/src/modules/`, `src-tauri/src/catalog.rs`, `src-tauri/src/ipc/mod.rs`
8. `src/lib/manifest.ts` (zod), `src/lib/bus.ts` (frontend event bus)
9. PATTERN ONLY (read-only, §51): `/c/laragon/www/Simple-Signage/docs/01-ARCHITECTURE/15-plugin-extensibility.md`
   — §2 four architectures, §3 event system, §5 breaking-change windows, §6 block migration
10. `docs/NAMING-CONVENTION.md`, `docs/DECISIONS.md` (§51 no-porting, §58 RBAC gate)
