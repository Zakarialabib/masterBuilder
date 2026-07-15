# Master — Broad Plan (builders perspective)

This is the **rebuilt plan** inspired by the original specs (`modularized.md`, the
signage SDK, the monetization roadmap) and the work done so far. It widens the lens from
"a skeleton" to "a set of builders that ship portable app modules."

> **Canonical architecture plan:** [`MASTER-CORE.md`](./MASTER-CORE.md) is the source of truth for the manifest-driven runtime + reusable elements (DataTable, CrudBuilder, ModelBuilder, Automation, ModulePage). The phase table below records _status_; read MASTER-CORE before scoping a leaf.
>
> **2026-07-13 rebuild (round 2):** the skeleton, the three builders, and a persisted-status
> just metadata — a `Module` trait + capability-bus + compile-time self-registration + a real
> state machine + an event bus. Phases K–N land that _before_ entitlements, sidecars, or the
> asset pipeline, because every later phase builds on the trait/context. See
> [DECISIONS.md §15–§22](./DECISIONS.md) for the rationale and the audit that drove it.
>
> **Historical context:** The `docs/platform/*` docs (e.g. `monetization.md`, `self-learning.md`, `theming.md`) are **SUPERSEDED** — retained for historical context after the DECISIONS §51 pivot (Master is the product, not a portable kernel), not current instruction. They remain useful as background; for live guidance read `MASTER-CORE.md` + `DECISIONS.md`.

## 1. The three builders (the product surface)

Master's value is three composable builders. Each is a self-contained, reusable surface.

### 1.1 DatabaseBuilder (done — live)

- **What:** create/drop tables dynamically; CRUD rows through a grid.
- **Where:** `src-tauri/src/db/dynamic.rs` (Rust) ↔ `src/routes/DatabaseStudio.tsx`.
- **Why this shape:** identifier allowlist + parameterized values ⇒ no SQL injection;
  the same engine powers every app's storage. Used by all other builders.
- **Status:** functional. `db_create_table / db_select / db_insert / db_update / db_delete`
  all wired to IPC + UI with progress + try-catch toasts.

### 1.2 CrudBuilder (next)

- **What:** from any DatabaseBuilder table, generate a typed CRUD UI + API automatically.
- **Where:** a `src/routes/CrudBuilder.tsx` that reads `db_describe_table` and renders
  list/detail/forms. Reuses `useDatabase` hooks.
- **Why:** every app module (CRM contacts, invoices, signage displays) is CRUD over a schema.
  Building it once ⇒ zero per-module UI boilerplate.
- **Pattern:** table → fields → form schema → auto form (the same `props: Record<string,string>`
  model the BlockEditor uses).

### 1.3 PageBuilder / BlockEditor (done — live)

- **What:** drag-and-drop page composition with ready templates, JSON-serialized blocks.
- **Where:** `src/routes/BlockEditor.tsx` (dnd-kit).
- **Why:** portable page model shared across app suites; premium templates = JSON assets.

## 2. The module lifecycle (the glue)

```
choose  →  install  →  import/upload  →  configure  →  activate  →  run
  │           │            │                  │             │
  pick      progress     validate          feature        module_ensure_active
  from       bar +        manifest via      flags +        (stub now; real
  catalog     try/catch   zod              config_fields   lifecycle next)
             notify
```

Every step shows a **progress bar** and **try-catch notification** (see `src/stores/notifications.ts`

- `src/components/ui/Toaster.tsx`). This is the UX contract for all module operations.

### Install / choose

- Modules page lists scanned manifests; "Choose" calls `module_ensure_active` (real backend
  stub) wrapped in a staged progress toast.

### Import / upload

- Drag/drop or pick a `.json` manifest → validated with zod → registered (UI) → rescan.
- The Rust side will copy it into `module-manifests/` + reload the registry (deferred).

### Demo

- "Load demo" ships a bundled sample manifest via the same progress flow.

## 2.1 Target module architecture (round 2)

The phase-G lifecycle made activation _durable_ but not _real_: the registry holds parsed
manifests, not runnable modules. The next shift turns a module into a **behavior** the host
can call. Five pieces, each landing in its own phase:

1. **`Module` trait** (`master-modules`) — the behavior contract. Everything (embedded,
   sidecar, standalone) implements it, so transport swaps behind the trait with zero consumer
   change. Kept **synchronous** (no `async_trait`) because start/stop are fast in-process calls;
   a module that needs async spawns its own threads internally.
   ```rust
   pub trait Module: Send + Sync {
       fn id(&self) -> &str;
       fn start(&self, ctx: &ModuleContext) -> Result<(), String>;
       fn stop(&self, ctx: &ModuleContext) -> Result<(), String>;
   }
   ```
   Discovery is **JSON-manifest scan** (`module-manifests/*.json`), not link-time `inventory` —
   this keeps modules inspectable/editable at runtime and avoids the `inventory` compile-time
   coupling. A real sidecar binary is launched via `SidecarTransport` (§2.1.5) when the manifest
   declares `mode: "sidecar"`.
2. **`ModuleContext` (capability-bus)** — replaces the `AppState` god-struct. A module
   requests only what it needs via a `ModuleTransport` (`CanStore`/`CanConfig`/`CanLog`/
   `CanEmit`/`CanEnqueue` collapsed into one `request(ModuleRequest)` channel), injected at
   `start()`. New modules add capability without editing `app_state.rs` — this is the structural
   fix for the smeMaster 773-command explosion.
3. **Manifest-driven discovery** — the host scans `<id>.json` manifests at boot (dev probe +
   `bundle.resources` in release), parses them, and registers each as an embedded module. JSON
   manifests are the single source of truth (tables/events/config/entitlements), not compiled
   registration.
4. **Real state machine** — allowed-transition table (`next_state`); `start()` flips
   `Starting→Active` only on `Ok`, `Failed { error }` on `Err`; the existing `module_status.error`
   column finally gets written. Dependency-ordered activation is a follow-up (topological sort
   over `dependencies`).
5. **Event bus** — in-process `EventBus` (`subscribe` / `publish`) so the `events` declared in
   manifests (`db:change`, etc.) actually flow. Sidecar transport later replaces the in-process
   channel behind the same `request` API.

### What this unlocks (and the order it actually shipped)

- **Entitlements (phase I)** gate `Module::start` via `EntitlementEngine` — one injection
  point, not a per-command check.
- **Structured query + queue workers (phase M)** = `db_query` with validated `WHERE`/`ORDER BY`
  plus a real `QueueService` background worker thread; `QueueService` stops being inert.
- **`Module` trait + capability-bus + state machine + event bus (phase L)** = the round-2 core.
- **Sidecar transport (phase N)** = a `SidecarTransport` impl of `ModuleTransport` that spawns a
  binary and proxies `request` over JSON-lines stdio; same trait, different execution context.
- **Cross-app `modules.db` (phase O)** = the same `ModuleRegistry` + `module_status` schema
  pointed at a shared DB path; no rework.

## 3. Inspirations absorbed

- **signage-source-sdk** → the "author once, register many" pattern becomes the module pattern.
- **modularized.md** → `ModuleStatus` enum + manifest schema are implemented verbatim.
- **monetization roadmap** → entitlements expressed as optional `licensing` module + feature
  flags, not hardcoded paywalls (see `docs/platform/monetization.md`).
- **Stremio/proxy** → `proxy_content` (ETag cache, CORS-free) reused for any feed.

## 4. Roadmap

| Phase   | Deliverable                                                                                                                                                                                                                                                                                                                                                              | Status                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| A       | Skeleton: Rust core + React 19 + Tailwind 4 + typed IPC                                                                                                                                                                                                                                                                                                                  | done                                                                                 |
| B       | Core essentials: errors, logging, db pool, config, auth, network, queue, windows                                                                                                                                                                                                                                                                                         | done                                                                                 |
| C       | Module system: manifest scan + registry + UI                                                                                                                                                                                                                                                                                                                             | done (stub lifecycle)                                                                |
| D       | **DatabaseBuilder (live CRUD)**                                                                                                                                                                                                                                                                                                                                          | done                                                                                 |
| E       | PageBuilder / BlockEditor (drag-drop)                                                                                                                                                                                                                                                                                                                                    | done                                                                                 |
| F       | **CrudBuilder (auto UI from schema)**                                                                                                                                                                                                                                                                                                                                    | done                                                                                 |
| G       | **Real module lifecycle: start/stop/restart + persisted status (`module_status` table)**                                                                                                                                                                                                                                                                                 | done                                                                                 |
| H       | **Dynamic DDL polish: indexes / FKs / add-drop column**                                                                                                                                                                                                                                                                                                                  | done                                                                                 |
| K       | **Release-build correctness pass: bundled migrations (`include_str!`), `WebviewUrl::App`, licensing IPC already wired, atomic DDL, reserved-word denylist, `Arc<dyn AuthProvider>`, `reqwest` 30s timeout, `parking_lot`, config flag cache, declarative tier map**                                                                                                      | done                                                                                 |
| I       | **Entitlement engine (`licensing` module) + paywall UI — gates `Module::start`**                                                                                                                                                                                                                                                                                         | done                                                                                 |
| J       | **Asset pipeline for premium templates/blocks (SDK `AssetBundle` + frontend import/export + tests)**                                                                                                                                                                                                                                                                     | done                                                                                 |
| M       | **Queue workers (real `QueueService` worker thread) + structured dynamic query (`WHERE`/`ORDER BY` on validated columns)**                                                                                                                                                                                                                                               | done                                                                                 |
| L       | **`Module` trait + `ModuleContext` capability-bus + manifest-driven discovery + real state machine (`next_state`) + `EventBus`**                                                                                                                                                                                                                                         | done                                                                                 |
| N       | **Sidecar transport** behind the `Module` trait (`SidecarTransport` over JSON-lines stdio)                                                                                                                                                                                                                                                                               | done                                                                                 |
| O       | **Cross-app shared `modules.db`** (same `ModuleRegistry` + `module_status` schema; point two apps at one DB path)                                                                                                                                                                                                                                                        | done                                                                                 |
| P       | **Dynamic Model abstraction** — one `ModelDef` yields DB table + auto CRUD form + query/insert API + permission hook (`crates/modules/src/model.rs`, `src-tauri/src/models/mod.rs`, `src/routes/ModelBuilder.tsx`)                                                                                                                                                       | done                                                                                 |
| Q       | **Capability enforcement + Ed25519 manifest signing** (deny-by-default `Can*` check at `Module::start`; unsigned manifests quarantined) — see `docs/modules/module-signing.md` + DECISIONS §30                                                                                                                                                                           | done                                                                                 |
| IX      | **Module-system infrastructure** — always-active modules auto-start at boot (`ModuleRegistry::start_active`); `module_rescan` IPC re-reads manifests + restarts active modules; trust anchor seeded only when `enforce_manifest_signing` is on                                                                                                                           | done                                                                                 |
| IT      | **Test harness** — SDK unit tests (signing/capability roundtrip) + host integration tests (`tests/module_gate.rs` deny-by-default gate; `tests/registry.rs` open-vs-enforced quarantine + always-active start) + React/Vitest (`src/bindings/internal.test.ts` mock contract; `ModuleCard.test.tsx` capability/signature surface)                                        | done                                                                                 |
| UX      | **Award-class UI/UX** — `framer-motion` route/page transitions (`AnimatedRoutes` + `PageTransition`); glassmorphism `ModuleCard` with capability + signature badges; first-run **Setup Wizard** (`SetupWizard.tsx`) with staged step transitions; progress-rail onboarding; no marketplace/remote yet                                                                    | done                                                                                 |
| UX2     | **UX polish pass** — ⌘K `CommandPalette` (keyboard-first: ⌘K/Ctrl+K toggle, arrow-nav, Enter/Esc); first-run auto-wizard gated by persisted `useUi.firstRun`; `prefers-reduced-motion` honored across `PageTransition`/`Stagger*`; `Skeleton` loader primitive                                                                                                           | done                                                                                 |
| TH      | **Customizable theming (smeMaster parity)** — CSS-var token system; `ThemeProvider` mirrors smeMaster `ThemePreference` (mode, 9 accent presets w/ custom hex, surface flat/glass, density, reduceMotion, radius). `ThemeSwitcher` in AppShell header. See `docs/platform/theming.md`                                                                                    | done                                                                                 |
| SL      | **Self-learning knowledge base** — `docs_list`/`docs_read` IPC (sandboxed to docs/) + `KnowledgeDrawer` (reads DECISIONS/PLAN at runtime; ⌘? to open). App "learns" from its own decisions/plans. See `docs/platform/self-learning.md`                                                                                                                                   | done                                                                                 |
| DT      | **Reusable editable DataTable + dynamic CRUD MVP** — `DataTable` (sort/edit/delete, themable) + `ModelTable` (binds to runtime table via db_* capability-bus). DatabaseStudio now uses `ModelTable`. See `docs/builders/datatable.md`                                                                                                                                    | done                                                                                 |
| EC      | **Reusable `EditableCell` (inline edit)** — input + Enter/Esc commit/cancel, drives every editable DataTable column; parity with smeMaster/Simple-Signage ad-hoc pattern they recommend extracting. See `docs/builders/datatable.md`                                                                                                                                     | done                                                                                 |
| RC      | **Reusable UI primitive library** — `Modal`+`ConfirmDialog`, `DataList`, `SegmentedControl`, `Card`, `EmptyState` (built by 3 parallel subagents, each Vitest-verified). Wired into Dashboard (Card/SegmentedControl/EmptyState) + DatabaseStudio (DataList table picker + ConfirmDialog drop) + ModelTable (Modal add + ConfirmDialog delete). See `docs/COMPONENTS.md` | done                                                                                 |
| V5      | **Setup Wizard (stepper)** — modules contribute steps; wizard emits manifest+config; first-run + "add module" flows — see `src/components/modules/SetupWizard.tsx` (UX row)                                                                                                                                                                                              | done                                                                                 |
| R       | **Remote catalog + marketplace** (install-from-URL registry; `assets` module for premium delivery; billing wired to phase-I entitlements)                                                                                                                                                                                                                                | done (slice 1: local catalog, §41; remote registry deferred)                         |
| S       | **Event surface + automation engine** (outbound webhooks subscribe to EventBus; `AutomationRule` = trigger event + ordered actions [emit/webhook/db_insert/module_request]; event log + UI) — see `docs/modules/automation.md`                                                                                                                                           | done                                                                                 |
| T       | **RBAC / workspaces / module migrations / i18n** (roles bound to modules+features; tenant isolation; per-module migration runner; per-module translations)                                                                                                                                                                                                               | done (slice 1: `rbac_check` + Roles UI, §42; boundary enforcement deferred)          |
| U       | **Observability + mobile parity** (per-module health + metrics; module mobile contract)                                                                                                                                                                                                                                                                                  | next                                                                                 |
| CV1     | **Convergence** — shared-kernel extraction from smeMaster + Simple-Signage into Master; `active_suite` boot switch                                                                                                                                                                                                                                                       | DROPPED 2026-07-14 — Master is the product, not a portable kernel; see DECISIONS §51 |
| CV2     | **Convergence** — pilot business module (CRM) as a real `Module` reusing smeMaster reference                                                                                                                                                                                                                                                                             | DROPPED 2026-07-14 — Master is the product, not a portable kernel; see DECISIONS §51 |
| CV3     | **Convergence** — pilot signage module (Display/Playlist) reusing Simple-Signage reference                                                                                                                                                                                                                                                                               | DROPPED 2026-07-14 — Master is the product, not a portable kernel; see DECISIONS §51 |
| CV4     | **Convergence** — app-suite selection + `feature_flags` gating (same binary serves crm + signage)                                                                                                                                                                                                                                                                        | DROPPED 2026-07-14 — Master is the product, not a portable kernel; see DECISIONS §51 |
| CV5     | **Convergence** — full port wave (business + signage, dependency-ordered)                                                                                                                                                                                                                                                                                                | DROPPED 2026-07-14 — Master is the product, not a portable kernel; see DECISIONS §51 |
| EX1–EX6 | **Excellence** — docs site, i18n, tests/CI, security posture, a11y, governance (adopt from siblings)                                                                                                                                                                                                                                                                     | next                                                                                 |
| V1      | **Migrations & file import** — drag-drop `.sql`/`.db`/`.json` into DatabaseBuilder; `db_import_*` IPC; safe executor reusing Rust `run_migrations`; staged preview→apply                                                                                                                                                                                                 | done (§37–§38)                                                                       |
| V2      | **CRUD filters + pagination** — wire backend `limit`/`offset` + multi-filter into CrudBuilder; list surface for Models                                                                                                                                                                                                                                                   | done (§37)                                                                           |
| V3      | **Theming customization** — `Theme` (mode/accent/radius/density) via CSS vars + app config; per-suite default; adopt sibling tokens                                                                                                                                                                                                                                      | done (§33–§34)                                                                       |
| V4      | **App configuration surface** — structured `AppConfig` UI (suite, locale, theme, flags, defaults); manifest `config_fields` rendered                                                                                                                                                                                                                                     | done (read-only render; value persist deferred — §40)                                |
| V5      | **Setup Wizard (stepper)** — modules contribute steps; wizard emits manifest+config; first-run + "add module" flows                                                                                                                                                                                                                                                      | done (§38)                                                                           |
| 54      | **Schema-driven validation/form layer** — `validation.ts` `FieldSchema`/`FieldType` (incl. `repeatable`); `ValidatedForm`/`ValidatedField`/`ModuleRecordForm` used by all module pages + Settings ModulesPanel                                                                                                                                                           | done                                                                                 |
| 55      | **Module/CRUD builders** — `ModuleBuilderModal` (create/edit manifest, `config_fields` repeatable editor, zod-validated before `moduleUpdateManifest`); `CrudBuilder` New Table modal + table-structure panel (add/drop column, drop table)                                                                                                                              | done                                                                                 |
| 56      | **Laravel-inspired core** — typed `bus.ts` (strict vs `MasterEventMap`), `defineModel`/`useModel` validated CRUD over `ipc.db*`, `useBus` hooks, zod `manifest.ts`, `npm run make` generator (`make:module                                                                                                                                                               | model                                                                                | event | table | page | component`) | done |

> **Why K before L:** the round-2 architecture rewrites boot paths and `AppState`; shipping
> the release-build correctness fixes first (bundled migrations/manifests, real window URLs)
> means phase L lands on paths that already work in an installed bundle — not CWD-relative
> scaffolding that has to be re-fixed.

### 4.1 DX & Setup Wizard track (V1–V5)

The builders are the product surface; this track makes them _discoverable and onboarding-friendly_
and closes gaps observed in smeMaster / Simple-Signage (neither exposes SQL/.db import or a setup
wizard through the builders). All status notes below are code-verified.

- **Backend already supports pagination** — `src-tauri/src/db/dynamic.rs` `db_query` honors
  `limit`/`offset` (capped at 1000) and `filters`/`order_by`. So **V2 is a frontend-only gap**:
  wire `useQueryRows` pagination + a multi-filter builder into `CrudBuilder`.
- **V1 — migrations & file import.** smeMaster moved SQL migrations to Rust
  (`src-tauri/src/db/migrations.rs` runs `*.sql` on boot; `migrations.ts` is now a stub);
  Simple-Signage `src/core/data/DataPortability.ts` does JSON-bundle import/export. Master should
  expose a **drag-drop dropzone in `DatabaseStudio`** for `.sql` (safe executor reusing
  `run_migrations`), `.db`/`.sqlite` (`ATTACH`), and `.json` (bundle) — staged preview→apply, same
  progress + try-catch contract as module install.
- **V3 — theming.** Today only `useUi.dark`. Promote to a `Theme` (mode/accent/radius/density)
  applied via CSS custom properties; adopt sibling theme tokens; per-suite default; Block-Editor
  templates reference theme vars.
- **V4 — app configuration.** Structured `AppConfig` UI (suite, locale, theme, feature flags,
  defaults, retention). Modules declare `config_fields` in manifests today — Settings should
  render them (ties to phases I/P).
- **V5 — Setup Wizard (stepper).** A step-by-step flow where **the module system and the stepper
  help each other**: modules contribute wizard steps via manifest (`wizard_steps`); the wizard
  walks Suite → Modules → Data Model (Model Builder + V1 import) → CRUD (V2) → Pages (Block
  Editor) → Theme (V3) → App Config (V4) → Review & Activate, and _emits_ a manifest + `AppConfig`
  - flags + theme. Every new module auto-surfaces its fields/events/steps in the wizard — the
    modular contract generates the onboarding. See
    [MODULAR-COMPARISON-AND-ROADMAP.md Part 4](docs/reference/modular-comparison-and-roadmap.md) for the full
    design and award-scorecard rows.

> **Cheap wins:** V1 and V2 mostly surface backend that already exists; V3/V4 are small (CSS vars +
> a Settings rewrite); V5 is the capstone that makes the modular story demo-ready.

## 5. Non-goals (locked out)

- No UI component library (Mantine) — raw Tailwind keeps modules portable.
- No codegen for IPC — hand-maintained `bindings/internal.ts` is the contract.
- camcontrol (SolidJS) excluded unless converted to React.
- No CWD-relative resource paths in release builds — migrations bundle via `include_str!`,
  manifests are packaged via `bundle.resources` (`../module-manifests`) and read from the
  installed location; the CWD-relative probe in `lib.rs` is a dev-only fallback, never the
  primary path.
- No runtime-loaded third-party binaries as _compiled_ modules — `inventory` is link-time
  discovery. Runtime 3rd-party modules must use the sidecar/standalone transport (phase N),
  not `libloading` into the host.

## 6. Plan verdict — is round-2 the best, or is there a better one?

**Verdict: round-2 is a strong, correct foundation — keep it. Two deliberate deviations from
the literal round-2 text made it better in practice, and one addition is worth making next.**

**What round-2 got right (keep):**

- The "three builders + module = behavior" framing is the right product shape.
- Landing the `Module` trait + capability-bus + state machine + event bus as the _core_ before
  entitlements/sidecar/queue was the correct dependency ordering. Everything since has built on
  it cleanly (no rework).
- SDK-is-shared (`master-modules` crate) so the same wire format travels to Simple-Signage and
  smeMaster.

**Two deviations I made (and why they're better):**

1. **Synchronous `Module` trait, not `#[async_trait]`.** start/stop are in-process, sub-ms calls.
   An async trait would force every module + the registry into `async`/`.await` ceremony for no
   benefit. A module that needs background work spawns its own thread (the `QueueService` worker
   is the proof). Lighter, easier to test, no executor coupling.
2. **JSON-manifest scan, not link-time `inventory` discovery.** `inventory` ties modules to the
   exact host compile graph — it blocks runtime install/import of third-party modules (a stated
   goal: "upload or import of module"). JSON manifests keep modules inspectable/editable at
   runtime and make the Modules page's install/import/upload flows real, not recompiles.

**One addition I recommend (next, post-skeleton):**

- **Dependency-ordered activation.** The state machine (`next_state`) is in; topological sort
  over `manifest.dependencies` at `start()` is the missing piece so module B that needs module A
  never boots first. Cheap to add and it's what makes a real "suite" (CRM→invoice→mail) boot
  deterministically.

**What I would NOT change:** the stack (React 19 + Tailwind 4), the hand-maintained IPC bindings,
and the "every module flow shows a progress bar + try-catch toast" rule — all three earned their
keep during this build.

Net: the plan is sound and executes. The only thing better than round-2 is round-2 _minus_
`async_trait` and `inventory`, _plus_ dependency ordering — which is exactly what's now in the
code.

> **Pivot (2026-07-14, DECISIONS §51):** The CV1–CV5 _convergence / port-the-SDK-into-Simple-Signage-and-smeMaster_ horizon is **DROPPED**. Master is the **product** — a builder app (onboarding → scaffold → discover/import → manifest authoring, gated by `devMode`). The sibling repos are READ-ONLY reference only; no code is ported. The `crates/modules` SDK is Master-internal, not a shared kernel for siblings.
