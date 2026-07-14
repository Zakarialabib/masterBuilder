# Roadmap — What's Done, What's Left, What's Next

> **Last updated:** 2026-07-14 (DECISIONS §39)
> **Source of truth:** [PLAN.md](./PLAN.md) (detailed phases) + [DECISIONS.md](./DECISIONS.md) (rationale)

---

## At a Glance

| Metric | Value |
|--------|-------|
| Phases completed | A–S + V1–V5 (DX track) |
| Phases remaining | Q, R, T, U, CV1–CV5, EX1–EX6 |
| Frontend tests | 59 (17 files) |
| Rust tests | 21 (13 integration + 8 SDK unit) |
| Docs / specs | 24 top-level + 10 specs + 1 reference |

---

## ✅ Shipped

| Phase | Deliverable | Spec | Decisions |
|-------|-------------|------|-----------|
| A | Skeleton: Rust core + React 19 + Tailwind 4 + typed IPC | — | §1–§5 |
| B | Core essentials: errors, logging, db pool, config, auth, network, queue | — | §6–§8 |
| C | Module system: manifest scan + registry + UI | [01](./specs/01-module-system.md) | §9 |
| D | **DatabaseBuilder** (live CRUD) | [02](./specs/02-database-builder.md) | §10 |
| E | **BlockEditor** (drag-drop) | [04](./specs/04-block-editor.md) | §11 |
| F | **CrudBuilder** (auto UI from schema) | [03](./specs/03-crud-builder.md) | §12 |
| G | Real module lifecycle + persisted `module_status` | [01](./specs/01-module-system.md) | §13 |
| H | Dynamic DDL polish: indexes / FKs / add-drop column | [02](./specs/02-database-builder.md) | §14 |
| I | **Entitlement engine** + paywall | [07](./specs/07-licensing-entitlements.md) | §15 |
| J | Asset pipeline for premium templates/blocks | — | §16 |
| K | Release-build correctness | — | §17 |
| L | **Module trait + capability-bus + state machine + EventBus** | [01](./specs/01-module-system.md) | §18–§22 |
| M | Queue workers + structured dynamic query | — | §23 |
| N | Sidecar transport behind the Module trait | — | §24 |
| O | Cross-app shared `modules.db` | — | §25 |
| P | **Dynamic Model abstraction** (`ModelDef`) | [05](./specs/05-dynamic-model.md) | §26 |
| S | **Event surface + automation engine** | [06](./specs/06-automation-engine.md) | §27–§32 |
| V1 | Migrations & file import (`.sql`/`.db`/`.json`) — backend + UI | [02](./specs/02-database-builder.md) | §37, §38 |
| V2 | CrudBuilder filters + pagination | [03](./specs/03-crud-builder.md) | §37 |
| V3 | Theming customization | [09](./specs/09-theming-app-config.md) | §37 |
| V4 | App configuration surface | [09](./specs/09-theming-app-config.md) | §37 |
| V5 | Setup Wizard (stepper with module-contributed steps) | [08](./specs/08-setup-wizard.md) | §38 |
| Q | Capability enforcement + Ed25519 manifest signing | [07](./specs/07-licensing-entitlements.md) | §30 (shipped before the DX track label; `crm.json` is a live signed module + `CapabilityGate`) |
| V4 N3 | Render module `config_fields` in Settings + Wizard | [09](./specs/09-theming-app-config.md) | §39 (read-only; value-persist deferred) |
| R | Local catalog + marketplace (slice 1) | — | §41 |
| T | RBAC (slice 1: roles + actor_roles + rbac_check) | — | §42 |

---

## 🔲 Next — Prioritized

> The canonical architecture for everything below is [`MASTER-CORE.md`](./MASTER-CORE.md) — the manifest-driven runtime + the reusable elements (DataTable, CrudBuilder, ModelBuilder, Automation, ModulePage). Read it before scoping a leaf.

| # | Phase | Deliverable | Spec | Why now | Owner |
|---|-------|-------------|------|---------|-------|
| 1 | **T (cont.)** | RBAC boundary enforcement (gate module/IPC by role) + user-directory/workspaces | — | Turn `rbac_check` into real access control | serialized (Rust + binding) |
| 2 | **R (cont.)** | Remote catalog registry (HTTP fetch), versioning, update/rollback | — | Promote local `catalog/` stand-in to a real registry | serialized (backend + UI) |
| 3 | **Module-page core** | Generic manifest-driven `ModulePage` (`/modules/:id`) rendering any manifest's tables/events/config — converts all 59 manifests into pages | — | Robust core: one surface, every module | mixed |
| 4 | **U** | Observability + mobile parity | — | Production readiness | mixed |
| 5 | **CV1–CV5** | Convergence: shared-kernel → pilot CRM → pilot Signage → suite gating → full port | [MODULAR-COMPARISON](./MODULAR-COMPARISON-AND-ROADMAP.md) | The thesis: unite smeMaster + Simple-Signage into Master | mixed |
| 6 | **EX1–EX6** | Excellence: docs site, i18n adoption, tests/CI, security, a11y, governance | — | Polish track | mixed |

---

## 📋 Which Spec to Work On Next

If you're picking up work right now, start here:

| Priority | Spec | What you'd build | Blocked by |
|----------|------|------------------|------------|
| **1** | [07-licensing-entitlements.md](./specs/07-licensing-entitlements.md) | Ed25519 manifest signing + capability enforcement | nothing — start now |
| **2** | [09-theming-app-config.md](./specs/09-theming-app-config.md) §N3 | `config_fields` in `ModuleInfo` → Settings renders them | needs `ModuleInfo` binding change (serialized) |
| **3** | [02-database-builder.md](./specs/02-database-builder.md) | Marketplace stub for R (remote catalog) | Q (signing must gate remote modules) |

After Q lands, **R** (marketplace) becomes the capstone — it makes modules installable at
runtime from a remote catalog, which is the full "portable module platform" thesis.

---

## Test Counts (verification gate)

```
npx tsc --noEmit -p tsconfig.json     # 0 errors
npx vitest run                        # 59 tests / 17 files (frontend)
npx vite build                        # must succeed
cd src-tauri && cargo test            # 21 tests (13 integration + 8 SDK)
```

---

## Decision Log

Every significant architecture change is recorded in [DECISIONS.md](./DECISIONS.md)
(§1–§39 so far). Each entry has: the decision, the rationale, and the verification
gate result. Start from the bottom for the most recent context.
