# Roadmap — What's Done, What's Left, What's Next

> **Last updated:** 2026-07-14 (DECISIONS §39)
> **Source of truth:** [PLAN.md](./PLAN.md) (detailed phases) + [DECISIONS.md](./DECISIONS.md) (rationale)

---

## At a Glance

| Metric                    | Value                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phases completed          | A–S + V1–V5 (DX track) + 54–56 (schema/forms, builders, Laravel core)                                                                                                                            |
| Phases remaining          | T (cont: boundary enforcement), R (cont: remote registry), config_fields persist, generic ModulePage core, U, EX1–EX6                                                                            |
| **Active frontier**       | **Builder-app pivot (DECISIONS §51):** dev-mode gate (`useUi.devMode`) hides builder surfaces from end-users; four builder stages — onboarding → scaffold → discover/import → manifest authoring |
| Dropped (2026-07-14, §51) | CV1–CV5 convergence / port-SDK into Simple-Signage & smeMaster — Master is the product, not a portable kernel                                                                                    |
| Frontend tests            | 90 (23 files)                                                                                                                                                                                    |
| Rust tests                | 28 (14 integration + 14 SDK)                                                                                                                                                                     |
| Docs / specs              | 14 top-level + 10 specs + 1 reference                                                                                                                                                            |

---

## ✅ Shipped

| Phase | Deliverable                                                                                                                | Spec                                       | Decisions                                                                                      |
| ----- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| A     | Skeleton: Rust core + React 19 + Tailwind 4 + typed IPC                                                                    | —                                          | §1–§5                                                                                          |
| B     | Core essentials: errors, logging, db pool, config, auth, network, queue                                                    | —                                          | §6–§8                                                                                          |
| C     | Module system: manifest scan + registry + UI                                                                               | [01](./specs/01-module-system.md)          | §9                                                                                             |
| D     | **DatabaseBuilder** (live CRUD)                                                                                            | [02](./specs/02-database-builder.md)       | §10                                                                                            |
| E     | **BlockEditor** (drag-drop)                                                                                                | [04](./specs/04-block-editor.md)           | §11                                                                                            |
| F     | **CrudBuilder** (auto UI from schema)                                                                                      | [03](./specs/03-crud-builder.md)           | §12                                                                                            |
| G     | Real module lifecycle + persisted `module_status`                                                                          | [01](./specs/01-module-system.md)          | §13                                                                                            |
| H     | Dynamic DDL polish: indexes / FKs / add-drop column                                                                        | [02](./specs/02-database-builder.md)       | §14                                                                                            |
| I     | **Entitlement engine** + paywall                                                                                           | [07](./specs/07-licensing-entitlements.md) | §15                                                                                            |
| J     | Asset pipeline for premium templates/blocks                                                                                | —                                          | §16                                                                                            |
| K     | Release-build correctness                                                                                                  | —                                          | §17                                                                                            |
| L     | **Module trait + capability-bus + state machine + EventBus**                                                               | [01](./specs/01-module-system.md)          | §18–§22                                                                                        |
| M     | Queue workers + structured dynamic query                                                                                   | —                                          | §23                                                                                            |
| N     | Sidecar transport behind the Module trait                                                                                  | —                                          | §24                                                                                            |
| O     | Cross-app shared `modules.db`                                                                                              | —                                          | §25                                                                                            |
| P     | **Dynamic Model abstraction** (`ModelDef`)                                                                                 | [05](./specs/05-dynamic-model.md)          | §26                                                                                            |
| S     | **Event surface + automation engine**                                                                                      | [06](./specs/06-automation-engine.md)      | §27–§32                                                                                        |
| V1    | Migrations & file import (`.sql`/`.db`/`.json`) — backend + UI                                                             | [02](./specs/02-database-builder.md)       | §37, §38                                                                                       |
| V2    | CrudBuilder filters + pagination                                                                                           | [03](./specs/03-crud-builder.md)           | §37                                                                                            |
| V3    | Theming customization                                                                                                      | [09](./specs/09-theming-app-config.md)     | §37                                                                                            |
| V4    | App configuration surface                                                                                                  | [09](./specs/09-theming-app-config.md)     | §37                                                                                            |
| V5    | Setup Wizard (stepper with module-contributed steps)                                                                       | [08](./specs/08-setup-wizard.md)           | §38                                                                                            |
| Q     | Capability enforcement + Ed25519 manifest signing                                                                          | [07](./specs/07-licensing-entitlements.md) | §30 (shipped before the DX track label; `crm.json` is a live signed module + `CapabilityGate`) |
| V4 N3 | Render module `config_fields` in Settings + Wizard                                                                         | [09](./specs/09-theming-app-config.md)     | §39 (read-only; value-persist deferred)                                                        |
| R     | Local catalog + marketplace (slice 1)                                                                                      | —                                          | §41                                                                                            |
| T     | RBAC (slice 1: roles + actor_roles + rbac_check)                                                                           | —                                          | §42                                                                                            |
| 54    | Schema-driven validation/form layer (`validation.ts`, `ValidatedForm`, `ValidatedField`, `ModuleRecordForm`, `repeatable`) | —                                          | §54                                                                                            |
| 55    | Module/CRUD builders (`ModuleBuilderModal`, CrudBuilder table-structure panel)                                             | —                                          | §55                                                                                            |
| 56    | Laravel-inspired core (`bus.ts`, `model.ts`, `useModel.ts`, `useBus.ts`, `manifest.ts`, `npm run make`)                    | —                                          | §56                                                                                            |

---

## 🔲 Next — Prioritized

> The canonical architecture for everything below is [`MASTER-CORE.md`](./MASTER-CORE.md) — the manifest-driven runtime + the reusable elements (DataTable, CrudBuilder, ModelBuilder, Automation, ModulePage). Read it before scoping a leaf.

| #   | Phase                      | Deliverable                                                                                                                                        | Spec                                                      | Why now                                                                              | Owner                       |
| --- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------- |
| 1   | **T (done §47)**           | RBAC boundary enforcement (require_feature guard on module lifecycle + Actors UI) — real access control landed; user-directory/workspaces deferred | —                                                         | `rbac_check` now gates module_start/stop                                             | serialized (Rust + binding) |
| 2   | **R (done §47)**           | Remote catalog: `catalog_fetch(url)` + "Add from URL" UI; promote to full registry (versioning/update) deferred                                    | —                                                         | Local `catalog/` + URL fetch both work                                               | serialized (backend + UI)   |
| 3   | **Module-page (done §47)** | Generic manifest-driven `ModulePage` (`/modules/:id`) — all 62 manifests render as pages; tables deep-link to Crud Builder                         | —                                                         | Robust core: one surface, every module                                               | mixed                       |
| 4   | **U**                      | Observability + mobile parity                                                                                                                      | —                                                         | Production readiness                                                                 | mixed                       |
| 5   | **CV1–CV5**                | Convergence: shared-kernel → pilot CRM → pilot Signage → suite gating → full port                                                                  | [MODULAR-COMPARISON](./MODULAR-COMPARISON-AND-ROADMAP.md) | DROPPED 2026-07-14 — Master is the product, not a portable kernel; see DECISIONS §51 | dropped                     |
| 6   | **EX1–EX6**                | Excellence: docs site, i18n adoption, tests/CI, security, a11y, governance                                                                         | —                                                         | Polish track                                                                         | mixed                       |
| 7   | **PX (Gates 1–5)**         | Plugin platform evolution: SDK lifecycle parity, sidecar protocol v1, `crates/plugin-*` convention, additive manifest fields, signed catalog install | [11](./specs/11-plugin-architecture-evolution.md)         | Evolve module system into plugin platform (SignSync pattern, no porting per §51)     | gated (approve per gate)    |
| 8   | **Mobile (Gates 1-5)**     | Companion standalone — signagemaster-companion (Tauri Android, adaptive fleet UI, license+QR pairing, APK/AAB → Play internal) + `signsync`→`signagemaster` rename (archived: signsync) + skill merge | [12](./specs/12-mobile-companion.md)                      | Fleet control on mobile without touching desktop (Q1-13 grill, 2026-09-04)           | gated (G1 docs→G2 repo→G3 signed→G4 SaaS→G5 rename) |
| 9   | **CrateLab (Phases A–D)**  | CrateLab Conformance Engine & Continuous Release Gate (semantic contract evolution, property fuzzing, shadow mock engine, golden cassettes, remedy autopilot) | [13](./specs/13-cratelab-conformance-engine.md)          | Transform passive test bench into autonomous conformance engine and release gate    | gated (Phases A–D)          |

---

## 📋 What to Work On Next

The actionable next items are tracked in the canonical plan
[`MASTER-CORE.md`](./MASTER-CORE.md) §4–§5. Priority order:

| Priority | Work                                                                         | Plan / spec                             | Why now                                              |
| -------- | ---------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------- |
| **1**    | RBAC boundary enforcement (gate `module_start` / `db_query` by `rbac_check`) | [`MASTER-CORE.md` §4](./MASTER-CORE.md) | turn `rbac_check` into real access control           |
| **2**    | `config_fields` value persist (`config_set_module` IPC)                      | [09](./specs/09-theming-app-config.md)  | N3 renders read-only today; persist is deferred      |
| **3**    | Remote catalog registry (HTTP fetch, versioning, update/rollback)            | [MODULE-DEMOS.md §5](./MODULE-DEMOS.md) | promote local `catalog/` stand-in to a real registry |
| **4**    | Generic manifest→page core (every manifest a first-class page)               | [`MASTER-CORE.md` §4](./MASTER-CORE.md) | beyond `ModulePage` + `?table=` deep-links           |

> **Already shipped** — do not re-pick: **Q** (signing + capability enforcement, §30),
> **V4-N3** (`config_fields` read-only render, §40), **R** slice 1 (local catalog, §41),
> **T** slice 1 (`rbac_check`, §42), and the whole DX track **V1–V5** (§37–§40).

---

## Test Counts (verification gate)

```
npx tsc --noEmit -p tsconfig.json     # 0 errors
npx vitest run                        # 90 tests / 23 files (frontend)
npx vite build                        # must succeed
cd src-tauri && cargo test            # 28 tests (14 integration + 14 SDK)
```

---

## Decision Log

> Every significant architecture change is recorded in [DECISIONS.md](./DECISIONS.md)
> (§1–§51 so far). Each entry has: the decision, the rationale, and the verification
> gate result. Start from the bottom for the most recent context.
