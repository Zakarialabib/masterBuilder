# Master Core Builder — the manifest-driven runtime

> **Canonical plan.** The "master core" is not a new app — it is the _pipeline_
> that turns a `module-manifest/*.json` into a live, editable, discoverable
> surface, and the **elements** that compose on top of it. This doc is the
> single source of truth for that pipeline and the lego pieces. Everything
> below is grounded in what already ships in this repo (see DECISIONS §30–§45).

---

## 1. The core contract (what "core" means)

A module manifest (`ModuleManifest`) carries four structural facts:

| Fact             | Field                          | What the core does with it                                                                                                 |
| ---------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| **Tables**       | `tables: ModuleTable[]`        | Provisions schema (Rust module `start()`); surfaces them in `CrudBuilder` + `ModulePage`.                                  |
| **Events**       | `events: ModuleEvent[]`        | Emitted on the `EventBus`; selectable as **triggers** in `Automation`.                                                     |
| **Capabilities** | `capabilities: Capability[]`   | Gate at `Module::start` via `CapabilityGate` (deny-by-default); shown as badges.                                           |
| **Config**       | `config_fields: ConfigField[]` | Authored/edited in the `ModuleBuilderModal` and persisted via `moduleUpdateManifest`; rendered in `Settings` ModulesPanel. |

The core guarantees: **import a manifest → its tables are editable, its events
are automatable, its config is visible, its capabilities are enforced.** No
per-module page required.

## 2. The pipeline (end to end)

```
module-manifests/*.json
        │  scan + Ed25519 verify (CapabilityGate; unsigned → quarantined)
        ▼
ModuleRegistry  ──start()──▶  provisions tables, subscribes events, opens capability bus
        │
        ├─▶ Modules page  (ModuleCard → Details → /modules/:id)
        ├─▶ Catalog page  (install → /modules/:id)
        ▼
ModulePage (/modules/:id)
   • tables  ──▶  deep-link /crud?table=<name>  ──▶  CrudBuilder (editable grid)
   • events  ──▶  listed; surfaced as Automation triggers
   • config  ──▶  edited in ModuleBuilderModal, persisted via moduleUpdateManifest; rendered in Settings ModulesPanel
   • caps    ──▶  badges + enforced at start
```

Every step uses the **same typed `ipc.*` surface** (`src/bindings/internal.ts`)
and **the same UI elements** (below). That is the "robust core": one path,
every module.

## 3. The elements (lego pieces that work with the core)

| Element                                                    | File                                       | Role                                                                                        | Core link                                        |
| ---------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **DataTable**                                              | `src/components/data/DataTable.tsx`        | Themed, sortable, inline-edit/delete/add grid. **Single source for ALL tabular rendering.** | Used by CrudBuilder + ModelBuilder + ModulePage. |
| **EditableCell**                                           | `src/components/data/EditableCell.tsx`     | Inline cell editor (text/number).                                                           | Backs DataTable.                                 |
| **ModelTable**                                             | `src/components/data/ModelTable.tsx`       | Model-aware grid wrapper.                                                                   | Models → CRUD.                                   |
| **PageHeader / Card / Modal / ConfirmDialog / EmptyState** | `src/components/ui/*`                      | Page chrome.                                                                                | Every route.                                     |
| **CrudBuilder**                                            | `src/routes/CrudBuilder.tsx`               | Auto CRUD UI from any table; reads `?table=`.                                               | Module tables land here.                         |
| **ModelBuilder**                                           | `src/routes/ModelBuilder.tsx`              | `ModelDef` → table + form + API; discoverable + links to CrudBuilder.                       | Dynamic models.                                  |
| **Automation**                                             | `src/routes/Automation.tsx`                | Rules engine; triggers = module `events`.                                                   | Module events.                                   |
| **BlockEditor**                                            | `src/routes/BlockEditor.tsx`               | Compose pages from blocks; blocks can embed core surfaces.                                  | Page composition.                                |
| **ModulePage**                                             | `src/routes/ModulePage.tsx`                | Manifest detail → tables/events/config + deep-links.                                        | The discoverability hub.                         |
| **ValidatedForm**                                          | `src/components/data/ValidatedForm.tsx`    | Canonical schema-driven record form; inline + banner errors, try/catch onSubmit.            | Backed by `validation.ts`.                       |
| **ValidatedField**                                         | `src/components/data/ValidatedField.tsx`   | Single control w/ inline validation; renders `repeatable` via `RepeatableField`.            | Backs `ValidatedForm`.                           |
| **ModuleRecordForm**                                       | `src/components/data/ModuleRecordForm.tsx` | Add/edit-record modal wrapping `ValidatedForm` in `Modal` chrome.                           | Every module page.                               |

**Rule (enforced by this plan):** no route renders its own `<table>` by hand.
If it shows rows, it uses `DataTable`. This keeps theming, a11y, inline-edit,
and sorting consistent across the whole app.

## 4. Current status (as of §46)

- ✅ Core pipeline live: scan → verify → registry → start → provision.
- ✅ RBAC slice 1 (`rbac_check`), catalog/marketplace slice 1, grouped sidebar, cohesive Settings.
- ✅ Discoverability loop closed: ModuleCard/Catalog → ModulePage → CrudBuilder.
- ✅ `DataTable` exists and is solid.
- ✅ `DataTable` unification done — `CrudBuilder` + `ModulePage` render rows via `DataTable` (leaf D, §46).
- ✅ `ModelBuilder` deep-links each model to `/crud?table=<model.id>` (leaf M, §46).
- ✅ `Automation` surfaces module-declared `events` as rule triggers (leaf A, §46).
- ✅ Schema-driven validation/form layer (§54): `validation.ts` `FieldSchema`/`FieldType` incl. `repeatable`; `ValidatedForm`/`ValidatedField`/`ModuleRecordForm` used by all module pages + Settings ModulesPanel.
- ✅ Module/CRUD builders (§55): `ModuleBuilderModal` (create + edit manifest, `config_fields` repeatable editor, zod-validated before `moduleUpdateManifest`); `CrudBuilder` New Table modal + table-structure panel (add/drop column, drop table).
- ✅ Laravel-inspired core (§56): typed `bus.ts` (strict vs `MasterEventMap`), `defineModel`/`useModel` validated CRUD over `ipc.db*`, `useBus` hooks, zod `manifest.ts`, `npm run make` generator (`make:module|model|event|table|page|component`).
- ⏳ Deferred: RBAC boundary enforcement; remote catalog registry; generic manifest→page core (currently served by `ModulePage` + `?table=`).

## 5. Build plan (parallel elements on the core)

Each item is a **disjoint leaf** (per `AGENTS.md` §3) with its own verified gate.

- **D — Unify tabular rendering on `DataTable`.** Refactor `CrudBuilder` +
  `ModulePage` to render rows via `DataTable` (columns derived from
  `dbDescribeTable` / manifest). Keep filters/ordering/`?table=` deep-link.
  Owns: `CrudBuilder.tsx`, `ModulePage.tsx`, `DataTable.tsx` (extend only if a
  needed prop is missing).
- **M — Model discoverability.** `ModelBuilder` lists each `ModelDef`; each row
  links to `/crud?table=<model table>`; creating a model makes it immediately
  editable + discoverable. Owns: `ModelBuilder.tsx`.
- **A — Automation ↔ module events.** `Automation` exposes module-declared
  `events` (via `module_manifest`) as rule trigger sources; a rule can react to
  `crm.contacts.created` etc. Owns: `Automation.tsx`.

Shared, single-writer (orchestrator/Rust) when needed: new IPC, `internal.ts`,
`AppState`. Leaves must NOT edit those.

## 6. Verify contract (every leaf, before return)

```
npm run typecheck   # tsc --noEmit  → 0 errors
npm run test        # vitest run    → existing tests still pass
npm run build       # vite build    → success
npm run lint        # eslint --max-warnings=0  → 0 warnings (pre-existing
                    #   warnings in Dashboard/DatabaseStudio/Roles are OUT of scope)
```

The orchestrator re-runs the full gate on the merged tree, then commits in
verified chunks and pushes to `origin/dev`.

## 7. Why this is the "cleanest master builder"

One manifest in → one consistent, themeable, editable, automatable surface
out. No 62 hand-written pages. The 5 bespoke example pages (Contacts/Tasks/
Displays/Playlists/Invoices) remain as showcase UX; everything else is served
by the core. This is what makes Master a _builder_ — modeled on the same
core design used in the Simple-Signage / smeMaster reference repos (read-only),
rather than a fixed app.
