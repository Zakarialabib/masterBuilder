# Master — Documentation Hub (start to end)

**Master** is an open-source, modular business-app **core** built on
**Tauri v2 + Rust + React 19 + Tailwind 4**. It is the shared kernel that converges
two sibling apps — **smeMaster** (CRM, mail, invoicing, automation) and
**Simple-Signage** (displays, playlists, cameras, vision) — into one portable module
platform. Features ship as *modules* that plug into one core; the same module runs
embedded, as a sidecar, or standalone.

This page is the map. Read it top-to-bottom for the whole story, or jump to a section.

---

## 0. Start here (3 documents)

| Doc | What it gives you |
|-----|-------------------|
| [PLAN.md](./PLAN.md) | The builders roadmap + every phase A–V with status. **The project plan.** |
| [MODULAR-COMPARISON-AND-ROADMAP.md](./MODULAR-COMPARISON-AND-ROADMAP.md) | Competitive landscape, convergence thesis, migrations/CRUD/theming/wizard design. |
| [NAMING-CONVENTION.md](./NAMING-CONVENTION.md) | The canonical naming rules for modules, DB, IPC, events, Rust, TS, SDK. **Follow this.** |

---

## 1. Core architecture at a glance

```
            ┌─────────────────────────────────────────────┐
            │   Tauri v2 host (src-tauri) + React 19 UI    │
            └─────────────────────────────────────────────┘
                            │ scans
            ┌───────────────▼────────────────────────────┐
            │  module-manifests/*.json  (single source)   │
            └───────────────┬────────────────────────────┘
                            │ parsed by
            ┌───────────────▼────────────────────────────┐
            │  master_modules crate (Tauri-free SDK)      │
            │   • Module trait  • ModuleContext (cap bus) │
            │   • EventBus      • CapabilitySet (deny-*)  │
            │   • next_state() state machine              │
            └───────────────┬────────────────────────────┘
                            │ powers
   ┌────────────────────────┼─────────────────────────────────┐
   │  DatabaseBuilder  │  CrudBuilder  │  BlockEditor  │  Models │
   └───────────────────────────────────────────────────────────┘
```

- **Shared kernel:** `crates/modules` (`master_modules`) — the only place a "module"
  is defined; consumed by host, sidecar, and both sibling apps.
- **Capability bus:** a module never gets a raw handle; it calls
  `ctx.request(ModuleRequest)` and is gated by a deny-by-default `CapabilitySet`.
- **Event bus:** `EventBus.publish/subscribe` + cross-cutting `EventHandler` (webhooks,
  automation, audit) without touching `emit` sites.
- **State machine:** `next_state(current, intent)` allows only legal transitions;
  status persisted in `module_status`.

→ Deep dive: [ARCHITECTURE.md](./ARCHITECTURE.md), [MODULE-SYSTEM.md](./MODULE-SYSTEM.md),
[specs/01-module-system.md](./specs/01-module-system.md).

---

## 2. The three builders (product surface)

| Builder | What it does | Status | Spec |
|---------|--------------|--------|------|
| **DatabaseBuilder** | Dynamic DDL + CRUD grid (the storage engine for everything) | done (D, H) | [02](./specs/02-database-builder.md) |
| **CrudBuilder** | Auto CRUD UI + API from any table | done (F); pagination/filters next (V2) | [03](./specs/03-crud-builder.md) |
| **BlockEditor** | Drag-drop page composition, JSON blocks, premium templates | done (E, J) | [04](./specs/04-block-editor.md) |
| **Dynamic Model** | One `ModelDef` → table + CRUD form + query API + permission hook | done (P) | [05](./specs/05-dynamic-model.md) |

Every app module is CRUD over a schema → build it once, reuse everywhere.

---

## 3. The module system (behavior, not metadata)

A module implements the `Module` trait (`id / start / stop`), is discovered by
scanning `module-manifests/<id>.json`, and is driven through a real state machine.
It can run **embedded** (in-process), as a **sidecar** (separate binary, JSON-lines
over stdio), or **standalone**. Discovery is JSON-manifest scan, **not** link-time
`inventory` — so modules stay installable/importable at runtime.

- Classification: `infrastructure` (always-on) · `optional` · `app`.
- Capabilities (deny-by-default): `schema_provision`, `db_read`, `db_write`, `emit`,
  `entitlement`, `network_fetch`, `*` (wildcard, infra only).
- Lifecycle: `registered → starting → active → stopping → stopped | failed`.

→ [MODULE-SYSTEM.md](./MODULE-SYSTEM.md), [MODULE-CONTRACT.md](./MODULE-CONTRACT.md),
[specs/01-module-system.md](./specs/01-module-system.md).

---

## 4. Phases — from start to end

Legend: ✅ done · 🔲 next.

### Shipped (✅)
| Phase | Deliverable |
|-------|-------------|
| A | Skeleton: Rust core + React 19 + Tailwind 4 + typed IPC |
| B | Core essentials: errors, logging, db pool, config, auth, network, queue, windows |
| C | Module system: manifest scan + registry + UI |
| D | **DatabaseBuilder** (live CRUD) |
| E | **BlockEditor** (drag-drop) |
| F | **CrudBuilder** (auto UI from schema) |
| G | Real module lifecycle + persisted `module_status` |
| H | Dynamic DDL polish: indexes / FKs / add-drop column |
| K | Release-build correctness (bundled migrations, `WebviewUrl::App`, reserved-word denylist) |
| I | **Entitlement engine** + paywall (gates `Module::start`) |
| J | Asset pipeline for premium templates/blocks |
| L | **Module trait + capability-bus + state machine + EventBus** |
| M | Queue workers + structured dynamic query (`WHERE`/`ORDER BY`) |
| N | Sidecar transport behind the Module trait |
| O | Cross-app shared `modules.db` |
| P | **Dynamic Model abstraction** (`ModelDef`) |
| S | **Event surface + automation engine** |

### Next (🔲)
| Phase | Deliverable | Spec |
|-------|-------------|------|
| Q | Capability enforcement + Ed25519 manifest signing | [07](./specs/07-licensing-entitlements.md) |
| R | Remote catalog + marketplace | — |
| T | RBAC / workspaces / module migrations / i18n | — |
| U | Observability + mobile parity | — |
| CV1–CV5 | Convergence: shared-kernel extraction → pilot CRM → pilot Signage → suite gating → full port | [MODULAR-COMPARISON Part 3](./MODULAR-COMPARISON-AND-ROADMAP.md) |
| EX1–EX6 | Excellence: docs site, i18n, tests/CI, security, a11y, governance | — |
| V1 | Migrations & file import (drag-drop `.sql`/`.db`/`.json`) | [02](./specs/02-database-builder.md) |
| V2 | CRUD filters + pagination | [03](./specs/03-crud-builder.md) |
| V3 | Theming customization | [09](./specs/09-theming-app-config.md) |
| V4 | App configuration surface | [09](./specs/09-theming-app-config.md) |
| V5 | Setup Wizard (stepper) | [08](./specs/08-setup-wizard.md) |

Full roadmap table with notes: [PLAN.md §4](./PLAN.md).

---

## 5. Features matrix

| Capability | Where | Phase |
|------------|-------|-------|
| Dynamic tables + CRUD | DatabaseStudio + `db_*` IPC | D, H |
| Auto CRUD UI | CrudBuilder | F (V2 next) |
| Drag-drop pages | BlockEditor | E, J |
| Declarative models | ModelBuilder | P |
| Module install/import | Modules page (progress + try-catch) | C, G |
| Entitlements / paywall | licensing module + Paywall | I (Q next) |
| Automation rules + webhooks | Automation console | S |
| Event bus fan-out | EventBus + EventHandler | L, S |
| Sidecar isolation | SidecarTransport | N |
| Cross-app DB | `modules.db` | O |
| SDK authoring | signage-source-sdk | SDK |
| Setup wizard | (planned) | V5 |

---

## 6. Convergence (smeMaster + Simple-Signage → Master)

Master is the **shared kernel**; `module-manifests/` is the union of both siblings'
features (it already carries `feature_flags` / `tool_types` / `active_suite`). The
convergence strategy: extract the kernel → pilot CRM (CV2) → pilot Signage
(CV3) → suite selection (CV4) → full port wave (CV5). The award case is built on the
modularity landscape in [MODULAR-COMPARISON-AND-ROADMAP.md](./MODULAR-COMPARISON-AND-ROADMAP.md)
(Part 1 competition, Part 3 convergence thesis + scorecard, Part 4 DX/wizard design).

---

## 7. DX & Setup Wizard track (V1–V5)

The builders are the product surface; this track makes them discoverable and
onboarding-friendly, closing gaps observed in both siblings (neither exposes
SQL/.db import or a setup wizard through the builders).

- **V1** drag-drop `.sql`/`.db`/`.json` into DatabaseBuilder (backend `run_migrations`
  already exists).
- **V2** wire backend `limit`/`offset` + multi-filter into CrudBuilder (frontend-only
  gap — `db_query` already paginates).
- **V3** `Theme` (mode/accent/radius/density) via CSS vars.
- **V4** structured `AppConfig` UI rendering manifest `config_fields`.
- **V5** Setup Wizard where modules contribute steps and the wizard *emits* a manifest
  + `AppConfig` + theme.

→ [PLAN.md §4.1](./PLAN.md), [specs/08-setup-wizard.md](./specs/08-setup-wizard.md).

---

## 8. Naming convention (canonical)

One identifier, one rule. Module ids, tables, IPC, capabilities, and events are
`snake_case`; TS components are `PascalCase.tsx`; SDK source ids are reverse-DNS.
The doc resolves 5 real conflicts between the siblings (module-id case, duplicated
`LicenseTier`, missing event registry, feature-flag case). **Read
[NAMING-CONVENTION.md](./NAMING-CONVENTION.md) before naming anything.**

---

## 9. Full document map

### Top-level docs
| File | Description |
|------|-------------|
| [INDEX.md](./INDEX.md) | This hub. |
| [PLAN.md](./PLAN.md) | Builders roadmap + all phases with status. |
| [MODULAR-COMPARISON-AND-ROADMAP.md](./MODULAR-COMPARISON-AND-ROADMAP.md) | Competition, convergence, DX/wizard design. |
| [NAMING-CONVENTION.md](./NAMING-CONVENTION.md) | Canonical naming rules + conflict log. |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Workspace layout, boot sequence, core concerns. |
| [MODULE-SYSTEM.md](./MODULE-SYSTEM.md) | Module identification, manifest, lifecycle, transports. |
| [MODULE-CONTRACT.md](./MODULE-CONTRACT.md) | Manifest schema, registry behavior, catalog. |
| [AUTOMATION.md](./AUTOMATION.md) | Phase S event surface + automation rules. |
| [DECISIONS.md](./DECISIONS.md) | Stack decisions + audit that drove round-2. |
| [MONETIZATION.md](./MONETIZATION.md) | Entitlement model as optional modules. |
| [COMPATIBILITY.md](./COMPATIBILITY.md) | Moving code between the three apps. |
| [DEVELOPER-GUIDE.md](./DEVELOPER-GUIDE.md) | Build/extend Master; **for AI agents**. |
| [SDK.md](./SDK.md) / [SDK-AND-INSPIRATION.md](./SDK-AND-INSPIRATION.md) | signage-source-sdk. |
| [PACKAGES.md](./PACKAGES.md) | Asset pipeline / premium delivery. |
| [WORKFLOW.md](./WORKFLOW.md) | Module + builder workflows. |

### Reference / history (`docs/reference/`) — superseded material, kept for context
| File | Description |
|------|-------------|
| [foundation-skeleton-plan.md](./reference/foundation-skeleton-plan.md) | **Superseded** original sub-project #1 skeleton plan. Predates round-2 and proposes React 18 + Mantine v7 + Specta auto-gen. Read only for archaeology. |

### Specs (`docs/specs/`) — each has Overview / Status checklist / Todo / Technical sheet
| File | Component | Phase |
|------|-----------|-------|
| [01-module-system.md](./specs/01-module-system.md) | Module trait, manifest, discovery, lifecycle, transports | C,G,L (Q next) |
| [02-database-builder.md](./specs/02-database-builder.md) | Dynamic DDL + CRUD + migrations import | D,H (V1 next) |
| [03-crud-builder.md](./specs/03-crud-builder.md) | Auto CRUD UI + filters/pagination | F (V2 next) |
| [04-block-editor.md](./specs/04-block-editor.md) | Drag-drop page builder | E,J |
| [05-dynamic-model.md](./specs/05-dynamic-model.md) | Dynamic Model abstraction | P |
| [06-automation-engine.md](./specs/06-automation-engine.md) | Event surface + automation | S |
| [07-licensing-entitlements.md](./specs/07-licensing-entitlements.md) | Licensing + entitlements + signing | I (Q next) |
| [08-setup-wizard.md](./specs/08-setup-wizard.md) | Setup Wizard stepper | V5 |
| [09-theming-app-config.md](./specs/09-theming-app-config.md) | Theming (V3) + App config (V4) | V3,V4 |
| [10-sdk-signage-source.md](./specs/10-sdk-signage-source.md) | signage-source-sdk | SDK |
| [_TEMPLATE.md](./specs/_TEMPLATE.md) | Spec format to copy for new components | — |

---

## 10. How to extend Master

1. Read [DEVELOPER-GUIDE.md](./DEVELOPER-GUIDE.md) + [NAMING-CONVENTION.md](./NAMING-CONVENTION.md).
2. Add a `module-manifests/<snake_case_id>.json` (id == file stem).
3. Implement the `Module` trait in `master_modules`; declare `capabilities`.
4. Build its surface with the three builders; add a spec in `docs/specs/`.
5. Every module flow shows a **progress bar + try-catch toast** (see `Modules.tsx`).

---

## 11. Status of this documentation set

- ✅ Canonical naming convention (resolves 5 sibling conflicts).
- ✅ 10 component specs with checklist + todo + technical sheet.
- ✅ Start-to-end hub (this file).
- 🔲 CI lint enforcing naming (see NAMING-CONVENTION §13).
- 🔲 Consolidate `LicenseTier` to one def (NC-2); add `src/lib/events.ts` registry (NC-3).
