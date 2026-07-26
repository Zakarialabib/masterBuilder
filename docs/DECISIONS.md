# Decisions & Deviations

This file records the architecture decisions for Master, especially where they **override**
the earlier `foundation-skeleton-plan.md` (sub-project #1) and `modularized.md`.

---

## 1. Stack (OVERRIDES old plan)

| Aspect    | Old plan (`foundation-skeleton-plan.md`) | **Master decision**                        | Why                                                                   |
| --------- | ---------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------- |
| React     | 18                                       | **19**                                     | matches Simple-Signage + smeMaster (portability)                      |
| UI lib    | Mantine v7                               | **none (raw Tailwind 4)**                  | Mantine components don't transfer to siblings; raw Tailwind does      |
| Router    | TanStack Router v1                       | **react-router-dom v7**                    | Simple-Signage uses it; simpler; smeMaster needs a light wrapper only |
| Tailwind  | v3 (implied)                             | **v4**                                     | matches siblings                                                      |
| IPC types | tauri-specta codegen                     | **hand-maintained `bindings/internal.ts`** | full control, deterministic build, no generator lock-in               |
| DB        | rusqlite + r2d2 (WAL)                    | **same**                                   | unchanged — compatible                                                |

> The old plan was written before the portability goal was explicit. We overrode it because
> building on React 18 + Mantine would have forced rewrites when moving code to/from the
> sibling apps. All other parts of the old plan (workspace layout, module slot, db service,
> logging, auth trait, window manager, boot sequence) are preserved.

## 2. Workspace shape

- Cargo workspace: `src-tauri` (binary) + `crates/modules` (shared SDK).
- `master-modules` has **no Tauri dependency** so it compiles inside sidecars and the host alike.
- Binary crate is named `master`, bundle id `com.master.desktop`, window title "Master".

## 3. IPC contract

- Every command returns `Result<T, AppError>`.
- `AppError` variants mirror `errors.json` / `error.json` **exactly** (Database, Io,
  Serialization, Network, Auth, NotFound, InvalidInput, Timeout, Busy, Internal,
  SubsystemInactive, SubsystemUnavailable, SubsystemNotFound).
- Frontend bindings include a **browser mock fallback** so the UI runs without Tauri.

## 4. Module system

- Registry scans `module-manifests/*.json` at boot (auto-discovery, no code change per module).
- `ModuleStatus` enum is identical to `modularized.md` §4.1 (registered/starting/active/...).
- Full lifecycle (start/stop/sidecar/cross-app) is deferred to the next phase but uses these
  same types — no rework later.

## 5. Dynamic schema & block editor

- `DatabaseStudio` models tables/columns in the frontend and previews `CREATE TABLE` SQL.
  The Rust `db_create_table`/`db_alter_table` commands are intentionally deferred (DB module
  phase) — the UI contract is fixed now.
- `BlockEditor` is functional: dnd-kit canvas + ready templates + JSON-serialized blocks.
  This is the shared page-builder for all app suites.

## 6. Auth

- `LocalProvider` (argon2id) implements an `AuthProvider` trait. OAuth plugs in later via the
  same trait with **zero change to consumers** (`useAuth`, IPC shape unchanged).
- Default admin `admin / admin123` seeded on first run; `force_pw_change` flag set.

## 7. Network / CORS

- `proxy_content` does server-side fetching with ETag conditional requests + TTL cache. This is
  the same pattern as the signage `proxy_content` command, so signage feed code ports directly.

## 9. Live DatabaseBuilder (added 2026-07-13)

- **When:** immediately after the skeleton compiled (`cargo check` + `tsc` green).
- **Where:** `src-tauri/src/db/dynamic.rs` (new) + IPC commands `db_*`, consumed by
  `src/routes/DatabaseStudio.tsx` via `src/hooks/useDatabase.ts`.
- **Why this decision over a preview-only tool:** the brief asked to "wire up and build a real
  module to see" — so the DatabaseStudio now performs actual DDL/DML, not just SQL preview.
- **Why the safety model:** table/column names go through a strict identifier allowlist
  (`validate_identifier`) and all values are bound as parameters (`rusqlite::types::Value`), so
  the dynamic schema path is injection-safe by construction. We deliberately did NOT expose raw
  `execute(sql)` to the frontend.

## 10. Notification + progress UX contract (added 2026-07-13)

- **When:** when wiring the module install/choose/import/upload/demo + DB CRUD flows.
- **Where:** `src/stores/notifications.ts` (zustand) + `src/components/ui/Toaster.tsx`.
- **Why:** the brief mandated "always progress bar and try catch notification message" on every
  install/choose/import/upload/demo. We centralized it so every flow uses one `notify.progress`
  → `notify.update(progress)` → `notify.success`/`notify.error` shape. Each long op shows a
  progress toast and any failure shows a red error toast — no silent failures.
- **Why not a library (react-hot-toast etc.):** zero extra deps; a ~60-line store is enough and
  keeps the bundle portable.

## 11. Module install/import/demo are staged-simulated for now

- **When:** building the Modules page UX.
- **Where:** `src/routes/Modules.tsx`.
- **Why:** the real module lifecycle (start/stop/sidecar) is deferred (PLAN phase G), but the UX
  (progress + try-catch + manifest validation via zod on import) is implemented now so it's
  correct when the backend lands. `module_ensure_active` is a real backend call; the surrounding
  staged progress is simulated.

## 12. CrudBuilder (auto UI from schema) — added 2026-07-13

- **When:** right after DatabaseBuilder (phase D) — phase F of PLAN.
- **Where:** `src/routes/CrudBuilder.tsx` + `useUpdateRow` hook in `src/hooks/useDatabase.ts`,
  route `/crud`, nav entry in `AppShell`.
- **Why this over hand-writing per-module CRUD:** every app module (CRM contacts, invoices,
  signage displays) is CRUD over a schema. CrudBuilder reads `db_describe_table` at runtime and
  renders list + inline edit/insert forms automatically, reusing the exact same `db_*` IPC and
  progress/notify contract as DatabaseBuilder. One builder serves all modules → zero per-module
  boilerplate.
- **Coercion rule:** form strings are coerced to the column's declared type (`INTEGER`/`REAL`→
  number, `BOOLEAN`→bool, else text) before `db_update`/`db_insert` — keeps the dynamic schema

## 13. Real module lifecycle (phase G) — added 2026-07-13

- **When:** after CrudBuilder — phase G of PLAN.
- **Where:** `src-tauri/src/modules/mod.rs` (renamed `ModuleRegistryStub` → `ModuleRegistry`),
  new IPC `module_start` / `module_stop` / `module_restart`, `AppState.modules` type updated.
- **What changed from the stub:** status is now **persisted** to a `module_status` table, so a
  module you start stays `active` across app restarts. `start/stop/restart` perform real
  `ModuleStatus` transitions and persist them. The Modules page "Choose" calls `module_start`
  (real backend), with Stop/Restart available once active.
- **Why this scope (not full sidecar transport yet):** true sidecar process spawning needs
  actual module binaries, which don't exist. The status machine + persistence is the honest
  MVP that makes activation real and durable; sidecar transport slots in later behind the same
  `start()` method without changing the frontend contract.
- **Cross-app `modules.db`:** deferred — the same `ModuleRegistry` + `module_status` schema
  ports to a shared DB later; no rework needed.

## 14. Dynamic DDL polish (phase H) — added 2026-07-13

- **When:** after the module lifecycle — phase H of PLAN.
- **Where:** `src-tauri/src/db/dynamic.rs` (`add_index`, `add_column`, `drop_column`,
  `add_foreign_key`) + 4 IPC commands (`db_add_index`, `db_add_column`, `db_drop_column`,
  `db_add_foreign_key`), surfaced in DatabaseStudio's "Schema tools" panel.
- **Why:** a real database builder must evolve schemas after creation — add columns, index hot
  paths, and enforce relationships. All four reuse the identifier allowlist, so they stay
  injection-safe (values are never interpolated; only validated names are).
- **FK note:** SQLite can't `ALTER TABLE ... ADD CONSTRAINT` post-hoc, so FKs are enforced via
  generated `BEFORE INSERT/UPDATE` triggers that `RAISE(ABORT)` on violation. This keeps
  referential integrity without a table rebuild.

---

## Round-2 rebuild (2026-07-13) — making "module" mean behavior

The phase-G lifecycle made module activation durable but the registry still holds _parsed
manifests_, not _runnable modules_. The round-2 shift (PLAN phases K–N) turns a module into
a behavior the host can call. The decisions below are the rationale; §20 is the correctness
audit that surfaced the must-fix-first items.

## 15. `Module` trait + `ModuleContext` capability-bus

- **When:** round 2 — PLAN phase L (the round-2 core).
- **Where:** `master-modules` gains `trait Module` + `struct ModuleContext`; `app_state.rs`
  `AppState` stops being a flat god-struct; services become capability traits (`CanStore`,
  `CanConfig`, `CanLog`, `CanEmit`, `CanEnqueue`) injected into `Module::start(&ctx)`.
- **Why over the current flat `AppState`:** today every new service edits
  [`app_state.rs`](file:///c:/laragon/www/master/src-tauri/src/app_state.rs) and every IPC
  command reaches into a concrete field. That is the seed of the smeMaster 773-command
  explosion [SDK-AND-INSPIRATION.md](./SDK-AND-INSPIRATION.md) warns about. A capability-bus
  inverts the dependency: a module declares what it _needs_, the host injects it, and a new
  module adds capability without touching `AppState` or the central IPC list.
- **Why a trait, not just data:** transport modes (embedded / sidecar / standalone) all
  implement the same `Module` trait, so swapping sidecar in later changes one impl, not
  consumers — the seam DECISIONS §13 promised but couldn't honor while modules were only
  manifests.

## 16. `inventory` self-registration + per-module IPC

- **When:** phase L.
- **Where:** `master-modules` exposes `inventory::collect!(ModuleDescriptor)`; each compiled
  module `inventory::submit!`s itself. The host iterates `inventory::iter::<Module>()` at
  boot instead of (only) walking `module-manifests/`. IPC groups per-module via
  `tauri-specta` `collect_commands![]` (or real Tauri plugins), replacing the single giant
  `generate_handler!` in [`lib.rs`](file:///c:/laragon/www/master/src-tauri/src/lib.rs).
- **Why:** [PACKAGES.md](./PACKAGES.md) §2 already recommended this; we're promoting it from
  "backlog" to "the round-2 discovery mechanism". JSON manifests stay as human-readable
  metadata (tables/events/config), not the compiled-module discovery path.
- **Con locked in:** compile-time-only discovery. Runtime 3rd-party modules go through the
  sidecar/standalone transport (phase N), never `libloading` into the host — see PLAN non-goals.

## 17. Real state machine + `Failed { error }` + dependency-ordered boot

- **When:** phase L.
- **Where:** [`modules/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/modules/mod.rs)
  `transition()` gains an allowed-transition table; `start()` flips `Starting→Active` only on
  `Ok` and `Failed` (with a persisted `error`) on `Err`. The existing `module_status.error`
  column finally gets written. `scan()` is replaced by a topological sort over manifest
  `dependencies` so infrastructure boots before the optional modules that need it.
- **Why:** today `transition()` allows any state → any state (e.g. `Active→Starting` with no
  guard), `start()` always succeeds, and `Failed` is never set. That's a status machine in
  name only. The `error` column is already in the schema but unused — wiring it is a one-line
  change that makes failures debuggable instead of silent.

## 18. Event bus as a core concern

- **When:** phase L.
- **Where:** new `master_modules::EventBus` (or `src-tauri/src/events.rs`) in `AppState` as
  `CanEmit`; manifests' `events` field becomes the subscription registry. The `db:change`
  event declared in [`module-manifests/db.json`](file:///c:/laragon/www/master/module-manifests/db.json)
  finally has somewhere to flow.
- **Why:** manifests already declare `events` (publishes/subscribes) but nothing emits or
  routes them — the field is documentation-only. A modular core without an event bus forces
  every cross-module interaction into a custom IPC command, which is exactly the command
  explosion we're avoiding. The in-process bus is the seed; sidecar transport later replaces
  the channel behind the same `CanEmit` trait.

## 19. Bundled resources — no CWD-relative paths in release builds

- **When:** phase K (must land before phase L rewrites boot).
- **Where:** [`lib.rs`](file:///c:/laragon/www/master/src-tauri/src/lib.rs) `manifests_dir()`
  and the `src/db/migrations` + `../../src-tauri/src/db/migrations` probes; migration files
  move to `include_str!`-bundled `const`s; module manifests resolve via the `bundle.resources`
  entry (`../module-manifests`) in release, with the CWD probe kept only as a dev fallback.
- **Why:** the current probes resolve against the process CWD. They work in `tauri dev`
  (run from the repo) and fail in an installed bundle where there is no repo on disk.
  Fixing this _before_ the round-2 boot rewrite means phase L lands on resource paths that
  already work in a real build. (Note: `app.path().resolve_resource` is not available in this
  Tauri version, so the release path uses `bundle.resources` + read-from-installed-location.)

## 20. Round-2 correctness audit (must-fix in phase K)

A full read of `src-tauri/src/*` + the IPC bindings surfaced the following. Each is a real
drift between docs and code or a release-build bug. Phase K ships these before the
architectural rewrite so L starts from green.

| #   | Severity            | File                                                                               | Finding                                                                                                                                                                                                                                                                                                           |
| --- | ------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **release-blocker** | [`lib.rs`](file:///c:/laragon/www/master/src-tauri/src/lib.rs)                     | `manifests_dir()` + migration paths are CWD-relative → break in installed bundle. Bundled via §19.                                                                                                                                                                                                                |
| 2   | **release-blocker** | [`windows/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/windows/mod.rs)     | `create()` hardcodes `http://localhost:1420` → new windows blank in production. Use `WebviewUrl::App`.                                                                                                                                                                                                            |
| 3   | **high**            | [`lib.rs`](file:///c:/laragon/www/master/src-tauri/src/lib.rs)                     | `license_status` / `license_activate` / `entitlement_check` are defined in [`ipc/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/ipc/mod.rs) but **not registered** in `generate_handler!`. Unreachable from frontend. Docs say phase I "next"; code already exists. Register or stub behind a feature flag. |
| 4   | **high**            | [`dynamic.rs`](file:///c:/laragon/www/master/src-tauri/src/db/dynamic.rs)          | `add_column` uses `DEFAULT ''` for every non-nullable type — wrong for `INTEGER`/`REAL`/`BOOLEAN` (should be `0` / `0.0` / `0`).                                                                                                                                                                                  |
| 5   | **medium**          | [`dynamic.rs`](file:///c:/laragon/www/master/src-tauri/src/db/dynamic.rs)          | `create_table` `drop_if_exists` runs `DROP; CREATE` via `execute_batch` with no transaction — non-atomic. Wrap in `tx`.                                                                                                                                                                                           |
| 6   | **medium**          | [`lib.rs`](file:///c:/laragon/www/master/src-tauri/src/lib.rs)                     | `run_migrations(...).ok()` swallows errors; the `current_version == 0` fallback hides silent schema corruption. Propagate.                                                                                                                                                                                        |
| 7   | **medium**          | [`dynamic.rs`](file:///c:/laragon/www/master/src-tauri/src/db/dynamic.rs)          | `validate_identifier` has no SQL reserved-word denylist — a table named `SELECT` passes.                                                                                                                                                                                                                          |
| 8   | **medium**          | [`ipc/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/ipc/mod.rs)             | `auth_login` constructs a new `LocalProvider` per call; the `AuthProvider` trait is never stored, so the "OAuth plugs in with zero consumer change" claim isn't realizable. Store `Arc<dyn AuthProvider>`.                                                                                                        |
| 9   | **medium**          | [`network/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/network/mod.rs)     | `reqwest::Client::new()` has no timeout → `proxy_content` can hang forever.                                                                                                                                                                                                                                       |
| 10  | **low**             | mixed                                                                              | `std::sync::RwLock` (auth, licensing) vs `parking_lot::Mutex` (network, queue, logging) — inconsistent. Standardize on `parking_lot` (no poisoning).                                                                                                                                                              |
| 11  | **low**             | [`config/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/config/mod.rs)       | `get_flag` re-reads + re-deserializes the whole config every call. Cache like `EntitlementEngine` does.                                                                                                                                                                                                           |
| 12  | **low**             | [`licensing/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/licensing/mod.rs) | `required_tier` is a hardcoded `match` — not data-driven from manifests. Make feature→tier declarative so modules ship their own gating.                                                                                                                                                                          |
| 13  | **design gap**      | [`dynamic.rs`](file:///c:/laragon/www/master/src-tauri/src/db/dynamic.rs)          | `select_rows` has no `WHERE`/`ORDER BY`; `update`/`delete` filter only by `id`. CrudBuilder will hit this ceiling. Phase M adds a safe structured-query path (column-op-value triples, validated).                                                                                                                |
| 14  | **design gap**      | [`queue/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/queue/mod.rs)         | `dequeue` exists but nothing polls it; modules can't register a worker. Phase L/M wires module workers to queue names.                                                                                                                                                                                            |
| 15  | **design gap**      | [`app_state.rs`](file:///c:/laragon/www/master/src-tauri/src/app_state.rs)         | `health` hardcodes `auth: true`; no real auth health check. Minor, but representative of the god-struct hand-wiring.                                                                                                                                                                                              |

## 21. Entitlements gate `Module::start` (reorders phase I after L)

- **When:** after phase L — was "next" in the round-1 roadmap, now explicitly _after_ the
  `Module` trait lands.
- **Why:** once a module is a `Module`, entitlement gating is one call site
  (`EntitlementEngine::check` before `Module::start`) instead of a per-IPC-command check.
  The `license_*` commands already written (§20 #3) wire in here. Reordering avoids writing
  per-command gating that has to be torn out when the trait lands.

## 22. Standardize on `parking_lot` + structured module errors

- **When:** phase K/L.
- **Where:** replace `std::sync::RwLock` in [`auth/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/auth/mod.rs)
  and [`licensing/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/licensing/mod.rs); add
  an `AppError::Module { id, phase, message }` variant (or reuse `SubsystemInactive` with a
  structured payload) so module lifecycle failures carry the module id + phase (`start`/`stop`).
- **Why:** `parking_lot` avoids poisoning panics under Tauri's multi-window load; a structured
  module error lets the frontend show _which_ module failed and _where_, instead of a generic
  `Internal`. The `error` column from §17 pairs with this.

## 23. Asset pipeline uses a shared SDK `AssetBundle` (phase J)

- **When:** phase J.
- **Where:** [`crates/modules/src/assets.rs`](file:///c:/laragon/www/master/crates/modules/src/assets.rs)
  (`AssetBundle`/`Template`/`Block` + `to_json`/`from_json` with dangling-child validation);
  [`src/lib/assets.ts`](file:///c:/laragon/www/master/src/lib/assets.ts) (zod schema + download/
  upload + progress/notify); wired into `BlockEditor` Import/Export.
- **Why:** premium templates/blocks are portable JSON. Putting the _shape_ in the shared SDK
  (with round-trip + dangling-child tests) means a template authored in Master loads verbatim in
  Simple-Signage/smeMaster. Two SDK unit tests guard the contract.

## 24. Structured query + real queue worker (phase M)

- **When:** phase M.
- **Where:** [`db/dynamic.rs` `query()`](file:///c:/laragon/www/master/src-tauri/src/db/dynamic.rs)
  (validated `WHERE` column-op-value triples + `ORDER BY` on validated columns; values bound, never
  interpolated) exposed as `db_query`; [`queue/mod.rs` `start_worker`](file:///c:/laragon/www/master/src-tauri/src/queue/mod.rs)
  (real `std::thread` worker draining a queue with a handler; `completed()` ring for UI).
- **Why:** §13/§14 were design gaps. The structured query moves `WHERE`/`ORDER BY` out of the
  "stringly-typed" zone safely; the worker turns `QueueService` from inert storage into something
  a module can actually drive (email/AI/media jobs). Query types live in the shared
  `crates/modules/src/query.rs` so sidecars speak the same wire format.

## 25. `Module` trait + capability-bus + state machine + event bus (phase L)

- **When:** phase L.
- **Where:** [`crates/modules/src/module.rs`](file:///c:/laragon/www/master/crates/modules/src/module.rs)
  (`Module` trait, `ModuleContext` via `ModuleTransport`, `EventBus`, `next_state`);
  [`src-tauri/src/modules/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/modules/mod.rs)
  (`HostTransport` dispatching `ModuleRequest`; registry drives the guarded state machine and
  invokes `Module::start`/`stop`).
- **Decision — synchronous trait, not `#[async_trait]`:** start/stop are in-process sub-ms calls;
  async would add `.await` ceremony with no payoff. A module needing background work spawns its own
  thread (the queue worker is the precedent).
- **Decision — JSON-manifest scan, not link-time `inventory`:** discovery stays runtime-editable so
  the Modules page's install/import/upload flows are _real_, not recompiles. `inventory` would
  couple modules to the host's compile graph and block third-party runtime import (a stated goal).
- **Why:** this is the seam `modularized.md` §3–§4 demanded — one trait, transport-swappable, with a
  real state machine that writes `module_status.error` on failure.

## 26. Sidecar transport behind the `Module` trait (phase N)

- **When:** phase N.
- **Where:** [`crates/modules/src/module.rs` `SidecarTransport`](file:///c:/laragon/www/master/crates/modules/src/module.rs)
  (spawns a binary, JSON-lines `ModuleRequest`/`ModuleResponse` over stdin/stdout); host
  [`modules/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/modules/mod.rs) selects it when a
  manifest declares `mode: "sidecar"` (falls back to host transport if the binary is absent).
- **Why:** the same `Module`/`ModuleTransport` contract as embedded — only the transport differs, so
  a module is portable between in-process and separate-binary execution with zero trait change. This
  is how a sibling app or a third-party module runs without being compiled into the host.

## 27. Cross-app shared `modules.db` (phase O)

- **When:** phase O.
- **Where:** the `ModuleRegistry` + `module_status` schema + `master-modules` SDK are already shared;
  two apps share a registry by opening a `DbPool` at the **same DB path** (e.g. a common
  `AppData\master\modules.db`, or one sibling's data dir). No schema rework.
- **Why:** "point both apps at one DB" reuses the exact persistence layer built in phase G/L — the
  registry, entitlements, and module status are identical across apps, so a module activated in
  Master is visible to Simple-Signage and vice-versa. The only addition needed per app is choosing
  the shared path at boot.
- **Next:** add dependency-ordered activation (topological sort over `manifest.dependencies`) so a
  suite (CRM→invoice→mail) boots deterministically — the one missing piece called out in PLAN §6.

## 28. Dynamic Model abstraction (phase P)

- **When:** phase P (after O; builds on the DatabaseBuilder→CrudBuilder chain).
- **Where:** [`crates/modules/src/model.rs`](file:///c:/laragon/www/master/crates/modules/src/model.rs)
  (`ModelDef` / `ModelField` / `FieldType` / `ModelPermissions` / `TableSpec` + `validate` +
  `to_table_spec`); [`src-tauri/src/models/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/models/mod.rs)
  (`ModelRegistry` persists defs to a `models` table + builds the backing table via `db::dynamic`);
  [`src/routes/ModelBuilder.tsx`](file:///c:/laragon/www/master/src/routes/ModelBuilder.tsx)
  (define fields → save → "build table" → auto CRUD via CrudBuilder).
- **Decision — one definition, four surfaces.** A `ModelDef` generates the DB table (DDL from
  `fields`), the list/detail auto-form (CrudBuilder consumes the same `fields`), the query/insert
  API (`db_query` / `db_insert` with the same column set), and a permission hook
  (`ModelPermissions` carrying `read`/`write` capability + an `entitlement` feature). This is the
  Frappe-Doctype / Strapi-content-type-builder leap: define once, get table+UI+API+gating with no
  hand-written CRUD.
- **Decision — SDK-portable `TableSpec`, not a host type.** `ModelDef::to_table_spec()` returns an
  SDK-local `TableSpec`/`ColumnSpec`; the host maps it onto `db::dynamic::CreateTableRequest`. Keeps
  the model contract free of Tauri/host deps so sidecars and sibling apps reuse it verbatim.
- **Decision — validation in the SDK.** `ModelDef::validate()` (identifier allowlist + SQL
  reserved-word denylist + duplicate/reference checks) runs before persist, so a bad model never
  reaches DDL. 4 SDK unit tests guard validate + `to_table_spec`.
- **Why:** closes scorecard #2 (Dynamic data modeling) — the dimension the comparison flags as the
  "business-app killer." It is what turns Master from "three builders" into "an app platform."

## 29. Event surface + automation engine (phase S)

- **When:** phase S (after P; the second scorecard demo-winner — "Event bus + Automation").
- **Where:** [`crates/modules/src/module.rs`](file:///c:/laragon/www/master/crates/modules/src/module.rs)
  (`EventHandler` trait + `EventBus::add_handler` + fan-out in `publish`);
  [`src-tauri/src/automation/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/automation/mod.rs)
  (`AutomationEngine` implements `EventHandler`: webhooks + rules + event_log);
  [`src-tauri/src/network/mod.rs`](file:///c:/laragon/www/master/src-tauri/src/network/mod.rs)
  (`http_post`); [`src/routes/Automation.tsx`](file:///c:/laragon/www/master/src/routes/Automation.tsx);
  full design in [`docs/AUTOMATION.md`](file:///c:/laragon/www/master/docs/AUTOMATION.md).
- **Decision — one bus, cross-cutting handlers.** `EventBus::publish` delivers to in-process
  subscribers _and_ fans out to registered `EventHandler`s. The automation engine attaches once,
  at boot, via `bus.add_handler(engine)` — so every event (from any module) hits webhooks + rules +
  log with zero changes at emit sites. Handler snapshot is taken under the subscriber lock then
  released, and each handler is `catch_unwind`-wrapped, so a re-entrant emit (event chaining) can't
  deadlock and a panicking handler can't break the publisher.
- **Decision — closed, typed action set (no scripting sandbox).** An `AutomationRule` runs an
  ordered list of typed actions — `emit` (chaining), `webhook`, `db_insert`, `module_request` —
  rather than free-form Lua/WASM. Each maps to an existing audited IPC path; the UI renders a form
  per action type. No embedded runtime to secure in v1.
- **Decision — non-blocking webhook delivery.** Outbound POSTs spawn on Tauri's async runtime
  (`tauri::async_runtime::spawn`); the bus publisher never awaits the network. The `reqwest` client
  inherits the 30s timeout (K9). Optional `secret` → `X-Webhook-Secret` header.
- **Why:** turns a bag of modules into a _workflow_ platform — `invoice.paid` can fire three systems
  from one UI rule. Pairs naturally with phase Q (capability enforcement + signing) as its security
  companion, and event_log is the seed for phase T/EX replay + audit.

## 30. Phase Q: capability enforcement + Ed25519 manifest signing (2026-07-14)

- **Decision — deny-by-default capability enforcement.** `CapabilitySet` is `GrantAll` (infra/admin modules) or `Allow(HashSet<Capability>)` built from `CapabilitySet::from_declared(manifest.capabilities)`; `allows(cap)` is true iff the cap is in the allow-set. `CapabilityGate` (host-side, `src-tauri/src/modules/mod.rs`) wraps every module transport and intercepts `ModuleRequest::Can(cap)`, replying `ModuleResponse::Allowed(self.caps.allows(cap))`; everything else forwards. The manifest's declared `capabilities` becomes the hard limit, not advice — a module asking for any cap it didn't declare is refused.

- **Decision — opt-in Ed25519 manifest signing.** `ModuleManifest` (SDK, `crates/modules/src/lib.rs`) gains `capabilities: Vec<Capability>` (default empty → deny all) and `signature: Option<ManifestSignature>`. `KeyRing` holds trusted `VerifyingKey`s; `dev_keyring()` registers a deterministic dev keypair so dev-signed manifests verify out-of-box. Enforcement is gated by config flag `enforce_manifest_signing` (default false): false → empty ring → open/dev mode where all 60+ existing unsigned manifests still load; true → ring seeded with `dev_keyring()` and any manifest failing `KeyRing::verify` is QUARANTINED at scan as `ModuleStatus::Failed` ("unsigned/untrusted manifest"), never started.

- **Rationale — matches the platforms we pattern after.** Tauri's own capability model (deny-by-default, explicit grants), Grafana plugin signing, and Forge module permissions all converge on the same shape: declare what you need, verify the source, refuse by default. We adopt the same posture at the module boundary so a third-party or sidecar module can't silently acquire `CanStore`/`CanEmit`/etc.

- **Decision — SDK-portable schema provisioning through the bus.** `ModuleRequest` adds `Can(Capability)` and `ProvisionSchema(model::TableSpec)`; `ModuleContext::can(cap)` dispatches `Can`. `ProvisionSchema` carries an SDK-local `TableSpec` mapped in `HostTransport` onto `db::dynamic::create_table`, so a module creates its own tables without any host-specific code. A `SchemaProvision` capability gates it.

- **Trade-offs — opt-in signing, and `GrantAll` for infra.** Signing is opt-in specifically so the 60+ existing unsigned manifests keep booting; flipping it on globally would quarantine every one. `GrantAll` exists so host/infra modules (db, auth, queue) keep full access without per-cap declarations. The cost is a transitional window where untrusted manifests load in open mode — accepted until `enforce_manifest_signing` is enabled in a given deployment.

- **Verification — end-to-end CV2 pilot.** `cargo check` green; `cargo test -p master-modules` 8/8 pass; a `CrmModule` (id `"crm"`) registered in `modules/mod.rs` scan() provisions `crm_contacts` (email PK-unique, full_name, company) + `crm_deals` (title, amount REAL, stage) via `ProvisionSchema`, logs, then emits `"crm.ready"` — proving `SchemaProvision` + capability-bus + EventBus together. Its signed `module-manifests/crm.json` was produced by `crates/modules/examples/sign_crm.rs` with the dev key.

## 31. Module-system infrastructure, test harness, and award-class UI/UX (2026-07-14)

- **Decision — make the module system _alive_, not just discovered.** Before this, boot called `modules.scan()` but nothing started the modules, so the capability bus was inert. Now `ModuleRegistry::start_active()` runs at boot (and after `rescan`) and starts every `always_active` module plus any previously-`Active` one. The state machine makes repeated starts idempotent. A new `module_rescan` IPC re-reads `module-manifests/` and restarts active modules — useful after dropping a new manifest without a full app restart.
- **Decision — add a real test harness (Rust host + React).** The repo had SDK unit tests (8) but **zero** host-side Rust tests and no frontend tests. Added `src-tauri/tests/module_gate.rs` (deny-by-default `CapabilityGate`: undeclared cap rejected before the inner transport, declared allowed, `Can` reflects the set, `GrantAll`/`empty` behaviour) and `src-tauri/tests/registry.rs` (open mode loads unsigned; **enforced mode quarantines unsigned** as `Failed`; always-active modules reach `Active`). React side: `vitest` + `@testing-library` + `jsdom` with `src/bindings/internal.test.ts` (mock-fallback contract for the module surface) and `src/components/modules/ModuleCard.test.tsx` (capability chips + signed/unsigned + quarantined badges). All 12 React tests + full `cargo test` green.
- **Decision — award-class UX via `framer-motion`.** Added `AnimatedRoutes` (location-keyed `AnimatePresence` page transitions: fade + blur + slide) and `PageTransition`/`StaggerGroup`/`StaggerItem` primitives. The Modules page was rebuilt as glassmorphism `ModuleCard`s (capability + signature surface, status pill, quarantined state) with a first-run **Setup Wizard** (`SetupWizard.tsx`): staged steps (Welcome → Suite → Modules → Review) with cross-fade transitions, a progress rail, and `onActivate` wired to the existing `module_start` IPC. No marketplace/remote-catalog, no demo modules — scoped to infrastructure + presentation per the user's directive.
- **Rationale — testing + transitions are demo-winners.** The scorecard's three demo-winners are Dynamic Models (P), Event bus + Automation (S), and Convergence (CV). Reliable host tests de-risk the trust boundary (Phase Q) so it can be flipped on in CI, and polished, predictable transitions are what make a modular app feel "single-surface" rather than a tool-belt.
- **Trade-offs — wizard activates locally, doesn't import remote code.** `SetupWizard` surfaces the _local_ catalog and activates selections; it does not fetch from a registry (that's phase R). Keeping the wizard local now means the onboarding flow is real and shippable without the marketplace dependency.
- **Verification — full gate green.** `cargo test` (SDK 8 + host integration), `cargo check`, `npx tsc --noEmit`, `npx vitest run` (12), `npm run lint`, `npx vite build` all pass.

- **Correction — manifest verification must use canonical (signature-free) bytes.** The first signing pass signed the full on-disk JSON (including the `signature` field) but `scan` verified the raw file bytes, so a correctly-signed manifest still failed verification. Fixed by adding `ModuleManifest::canonical_json()` (serializes with `signature: None`) and using it in `sign_manifest` callers, the `module_sign`/`module_verify` IPC, the `sign_crm` example, and the host `scan` verify. Regenerated `module-manifests/crm.json` accordingly. The `tests/registry.rs` enforced-mode test now proves signed loads + unsigned quarantines.

## 32. UX polish pass — command palette, first-run wizard, reduced motion, skeletons (2026-07-14)

- **Decision — keyboard-first command palette.** `CommandPalette` now opens on ⌘K/Ctrl+K (global keydown), with arrow-key navigation, Enter-to-run, and Escape-to-close; the search box remains for pointer users. This makes every route one keypress away, matching the "single continuous surface" goal from the UX row.
- **Decision — first-run auto-wizard.** The persisted `useUi.firstRun` flag (default `true`) gates the `SetupWizard` overlay in `AppShell` — on first login the user is walked through suite + module selection immediately, rather than discovering it from a button. Closing/dismissing sets `firstRun: false` (persisted), so it never nags again. This is the "wizard explanation / best transition" the user asked for, wired into the real boot flow.
- **Decision — honor `prefers-reduced-motion`.** `PageTransition`/`StaggerGroup`/`StaggerItem` now call `useReducedMotion()`; when set, transforms/blur/stagger are dropped and only a short fade remains. Award-winning motion should never hurt users with vestibular sensitivity — that's part of "top-notch".
- **Decision — `Skeleton` loader primitive.** Added to `PageTransition.tsx` (`Skeleton`) as the standard loading placeholder so route/list loading stays calm and layout-stable (no jumpy spinners). Routes can adopt it incrementally.
- **Rationale — polish is part of the deliverable, not a later nicety.** The user's "continue further more" plus "make everything award-winning" means app-wide consistency: transitions already covered every route via `AnimatedRoutes`; this pass closes the command/navigation/onboarding/accessibility gaps so the whole shell feels coherent.
- **Verification — green.** `npx tsc --noEmit` 0; `npm run lint` 0; `npx vitest run` 13 (added `CommandPalette.test.tsx` ⌘K-open + filter); `npx vite build` ok.

## 33. Customizable theming + reusable editable DataTable / dynamic CRUD MVP (2026-07-14)

- **Decision — CSS-variable token theming (not Tailwind config).** Tokens live in `src/styles/globals.css` as `--bg/--surface/--text/--accent/--radius/…`. `ThemeProvider` flips `data-theme`/`data-accent` on `<html>` and sets `--accent`/`--radius`; components read them via `bg-[var(--surface)]` etc. Rationale: Tailwind v4 is CSS-first, and centralizing tokens as vars makes smeMaster + Simple-Signage adopt the same design language without rebuilding Tailwind — directly serving the user's "perfect fit" across siblings.
- **Decision — `DataTable` is data-source agnostic; `ModelTable` binds it to runtime tables.** `DataTable` (`src/components/data/DataTable.tsx`) handles sort/edit/delete themably with plain callbacks. `ModelTable` wraps it and wires inline edits + add/delete to the `db_*` capability-bus (inferring columns from live schema via `useTable`). DatabaseStudio's hand-rolled grid was replaced by `ModelTable` — the reusable component is now the real CRUD surface. This is the "editable, datable, CRUD" MVP.
- **Decision — ship on a `dev` branch, push in chunks.** Per the user's directive, this work lands on `origin/dev` (not master) in verified chunks: each chunk runs `cargo test` + `tsc` + `vitest` + `lint` + `vite build` before commit/push.
- **Verification — green.** `cargo test` 20 Rust (models 3 + gate 5 + registry 4 + SDK 8); `npx tsc --noEmit` 0; `npx vitest run` 24 (added ThemeProvider 3, DataTable 5, kept ModelBuilder/ModuleCard/bindings); `npm run lint` 0; `npx vite build` ok.

## 34. Theming parity with smeMaster + autonomous demo seed + self-learning KB (2026-07-14)

- **Decision — align Master accent palette to smeMaster `COLOR_THEMES` for sibling parity.** Master's `data-accent` presets now use the exact ids/hexes smeMaster ships (indigo/violet/rose/emerald/amber/sky/orange/slate/frost). `ThemeProvider` also gained `surface` (flat/glass), `density` (compact/normal/relaxed), `reduceMotion` — mirroring smeMaster's `ThemePreference` so the two apps share one design language (the user's "perfect fit" across siblings). Tokens remain CSS vars (not Tailwind config) so they're portable.
- **Decision — autonomous first-launch seed.** `ModelRegistry::seed_demo()` creates a `contact` model + its table + 2 demo rows when the registry is empty, then `ensure_all()` builds every persisted model's table at boot. The app therefore opens with a live, editable, themed CRUD table (no manual setup) — the "simple MVP full of reusable components" the user wants. Idempotent (no-op if models exist).
- **Decision — in-app knowledge base (`docs_read`/`docs_list` IPC + `KnowledgeDrawer`).** The app reads its own `docs/*.md` (DECISIONS/PLAN) at runtime so it "learns" from accumulated decisions/plans. ⌘? opens the searchable drawer. IPC is sandboxed to the docs dir (basename only, `.md` only) — no path traversal.
- **Verification — green.** `cargo test` 21 (added models `seed_demo_is_idempotent` → 4 models +5 gate +4 registry +8 SDK); `npx tsc --noEmit` 0; `npx vitest run` 26 (added ThemeProvider 3, DataTable 5, KnowledgeDrawer 2, kept others); `npm run lint` 0. Pushed to `origin/dev` in chunks.

## 35. Reusable UI primitive library (RC) — built by parallel subagents (2026-07-14)

- **Decision — extend the reusable component library via parallel subagents.** Three leaf subagents ran concurrently, each scoped to disjoint NEW files + Vitest tests, self-verifying with `tsc --noEmit` + `vitest run`: (A) `Modal` + `ConfirmDialog`, (B) `DataList` + `SegmentedControl`, (C) `Card` + `EmptyState`. 20 new tests, all green; each agent touched only its own files (no Rust/bindings/existing components), so the tree stayed verifiable. This is the "self-learning, subagents in parallel, in a loop" pattern the user asked for — the orchestrator integrates + documents + commits, agents build.
- **Decision — wire primitives into real surfaces (not a toy gallery).** `Modal`+`ConfirmDialog` back ModelTable's add/edit + row-delete and DatabaseStudio's drop-table (replacing raw `confirm()`); `DataList` is the DatabaseStudio table picker; `Card`/`SegmentedControl`/`EmptyState` drive the Dashboard (stat cards + module-status filter + empty state). All read `docs/COMPONENTS.md` as the living catalog.
- **Verification — green.** `cargo test` 21; `npx tsc --noEmit` 0; `npx vitest run` 52 (was 29 → +20 primitive + integration); `npm run lint` 0; `npx vite build` ok. Pushed to `origin/dev` in chunks.

## 36. UI polish — grouped header, PageHeader, filled routes, rich setup wizard (2026-07-14)

- **Decision — canonical `PageHeader` primitive.** New `components/ui/PageHeader.tsx` (title + icon + description + meta + actions + optional secondary row). Every route now uses it, so users always know where they are and what they can do, even on an empty page. Replaces the per-page `<h1>` + raw `<p>` that were the previous default.
- **Decision — AppShell header reorganized into 3 grouped sections.** Previous layout was a single row with scattered controls (palette, health dots, theme, knowledge, account). Now `[ search | current page title | status | theme | knowledge | account ]` with a divider line. The full `ThemeSwitcher` collapsed to a single icon button → 420px popover. The status group is a single continuous pill (`3 modules · DB ● · Auth ●`). Net effect: the bar reads as one row with clear visual hierarchy.
- **Decision — SetupWizard suite tiles now preview what's inside.** The Suite step previously showed three near-empty tiles (crm / signage / blank). Each tile now carries icon + tagline + description + 3 feature bullets. Picking a suite replaces module selection with that suite's `presetModuleIds` (filtered to the live catalog). The Welcome step shows the 3-step flow as visual cards; the Review step shows suite + module count + core always-on as three summary cards.
- **Decision — every route has a real empty state.** Modules / Database / Crud / Models / Automation / BlockEditor / Logs / Settings all now show informative empty states with explicit next-step actions (Rescan, Open Crud Builder, Load template, etc.) instead of a thin title + blank body. The Logs page gains level segmented filter + search; the Database page gains a redesigned sidebar + main + 'select a table' hero.
- **Decision — historical reference plan moved to `docs/reference/`.** The original sub-project #1 `foundation-skeleton-plan.md` (React 18 + Mantine v7 + Specta auto-gen) was sitting in `.trae/documents/` — a personal workspace folder that should not be tracked. It is now `docs/reference/foundation-skeleton-plan.md` with a `> SUPERSEDED` header pointing readers at `docs/PLAN.md` + `docs/INDEX.md` + `docs/ARCHITECTURE.md`. `docs/INDEX.md` adds a Reference / history subsection.
- **Verification — green.** `npx tsc --noEmit` 0; `npx vite build` ok (2331 modules, 49 kB CSS, 693 kB JS). Committed in chunks: PageHeader+Dashboard → AppShell+CommandPalette → SetupWizard → all 8 routes → docs. Pushed to `origin/dev`.

## 37. DX track batch — CrudBuilder pagination (V2), theming+config surface (V3/V4), and `db_import` IPC (V1 backend) (2026-07-14)

- **Decision — run the DX track as a parallel orchestration per AGENTS.md.** The roadmap batch in `docs/AGENTS.md §6` was stale: V2 and V3 were partly done, and V1 was blocked on a non-existent `db_import` IPC. Research first (read `PLAN.md`/`DECISIONS.md`, the owned route files, `useDatabase.ts`, the Rust `db::dynamic`/`ipc`, and the `internal.ts` binding) established ground truth before any brief was written. Per `AGENTS.md §4`, the new IPC is a single-writer (serialized) task; the UI pieces are disjoint leaf agents.
- **Decision — V1 backend landed (unblocks the dropzone).** Added `db_import_file` (`#[tauri::command]`) in `src-tauri/src/ipc/mod.rs` + registered in `lib.rs` `generate_handler!`, backed by `db::import_file` in `src-tauri/src/db/dynamic.rs`. It is the safe, single-writer executor the spec asked for:
  - `Sql` → runs each non-empty statement through a new `db::run_migrations_raw` (transaction per statement; reuses the same safe-executor posture as `run_migrations`).
  - `Db`/`Bundle` → **deferred the UI dropzone to a follow-up leaf**; the backend is ready and takes base64 `.db`/`.sqlite` (copied via a temp-file `ATTACH … mode=ro` + per-row `INSERT` with bound params — portable, no extra rusqlite features) or a JSON `{ tables: { name: [ {col: val} ] } }` bundle.
  - All table names go through `validate_identifier`; all values are bound params. Returns `{ statements, tables }` for the staged preview→apply UI. The matching binding `ipc.dbImportFile` + `DbImportRequest`/`DbImportKind`/`DbImportResult` + a browser-mock case were added to `src/bindings/internal.ts`.
- **Decision — V2 (CrudBuilder pagination) is frontend-only and landed.** `useQueryRows` in `src/hooks/useDatabase.ts` (a single-owner shared hook, edited by the orchestrator) now forwards `limit`/`offset` to `ipc.dbQuery` — the backend `db_query` already honored them (capped 1000). A leaf agent added the pager UI to `src/routes/CrudBuilder.tsx`: `pageSize` (10/25/50/100) + `page` state, Prev/Next, and "last page" detection via `rows.length < pageSize`. Filter/order/table changes reset `page` to 0.
- **Decision — V3 (theming) was mostly built; only the Settings wiring was missing.** `ThemeProvider` (mode/accent/customAccent/surface/density/reduceMotion/radius) + `ThemeSwitcher` (full control set) already existed. A leaf agent replaced Settings' lone dark/light toggle with a live `<ThemeSwitcher />` so every theme control applies instantly. No theme store rewrite needed.
- **Decision — V4 (App config surface) scoped to what the bindings allow.** A leaf agent created `src/components/settings/AppConfigPanel.tsx` and mounted it in `Settings.tsx`: it renders the active suite (read-only from `useConfig`) and the feature flags (via `useConfig.setFlag`). The spec's N3 (render each module's `config_fields`) is **intentionally out of leaf scope** — the runtime `modules_list` payload (`ModuleInfo` in `internal.ts`) does not carry `config_fields`, so it requires a single-owner Rust+SDK+binding change. That is flagged as an orchestrator follow-up, not silently skipped.
- **Rationale — correct AGENTS.md scoping, don't expand into single-owner files.** Two UI briefs both touched `Settings.tsx`, so V3+V4 were merged into one agent owning `Settings.tsx` + `AppConfigPanel.tsx` (disjoint from the V2 agent that owns only `CrudBuilder.tsx`). The shared hook edit and the IPC change stayed with the orchestrator, exactly as `AGENTS.md §3` permits.
- **Verification — full gate green (orchestrator-confirmed).** `cargo check` + `cargo test` (Rust: 21 SDK + 13 host integration) pass; `npx tsc --noEmit` 0; `npx vitest run` **55** (was 52 → +3 `AppConfigPanel.test.tsx`); `npx vite build` ok (2332 modules). Remaining vite warnings (dynamic-import note on `notifications.ts`, >500 kB chunk) are pre-existing and unrelated to this batch.
- **Next (follow-up leaf, after this lands):** the V1 **dropzone UI** — new `src/components/modules/ImportDropzone.tsx` + wire into `DatabaseStudio.tsx`, consuming the now-ready `ipc.dbImportFile` with staged preview→apply (same progress + try-catch contract as module install). Also V4 N3 (config_fields rendering) once `ModuleInfo` gains `config_fields`.

## 38. DX track batch 2 — V1 import dropzone UI + V5 Setup Wizard stepper (2026-07-14)

- **Decision — ran V1-UI + V5 as two disjoint parallel leaf agents.** V1 owns `ImportDropzone.tsx` (new) + `DatabaseStudio.tsx` (mount); V5 owns only `SetupWizard.tsx`. No shared/single-owner file overlap, so they parallelize cleanly (AGENTS.md §3).
- **Decision — V1 dropzone landed and consumes the batch-1 IPC.** `ImportDropzone.tsx` is a controlled presentational component: drag-drop + file picker (`accept=".sql,.db,.sqlite,.json"`), kind detection by extension, staged preview card (detected kind + what-it-does note) → explicit **Import** button (preview→apply, never auto-import). `.db`/`.sqlite` → `ArrayBuffer`→base64 (`kind:"Db"`); `.sql`→text (`kind:"Sql"`); `.json`→text (`kind:"Bundle"`). Wraps `ipc.dbImportFile` in try/catch, shows `notify.progress`/`success`/`error`, and invalidates the `["db","tables"]` query on success so the sidebar refreshes. 4 unit tests with a mocked `ipc` (no Tauri).
- **Decision — V5 wizard gained a module-contributed step.** `STEPS` is now `Welcome → Suite → Modules → Configure → Review`. `ConfigureStep` is **honest about the runtime gap**: `ModuleInfo` does not yet carry `config_fields` in the binding, so it shows a per-selected-module read-only note ("config schema not yet exposed by the runtime") instead of inventing fields. `next`/`prev`/`finish` wiring preserved (still activates all selected + closes). This is the correct leaf scope — the config_fields backend+binding change is a single-owner task, flagged not silently skipped.
- **Orchestrator correction — the V1 leaf's self-reported "green" gate was FALSE.** Its own `ImportDropzone.test.tsx` was red (3/4 failing). Two defects fixed by the orchestrator before commit: (1) `vi.mock` factory referenced a `const` mock that Vitest hoists above → undefined `ipc.dbImportFile`; fixed with `vi.hoisted`. (2) `onImport` called `reset()` in `finally`, erasing the staged file + error before the failure assertions ran → moved `reset()` into the success branch only. Re-ran gate: tsc 0, vitest **59** (was 55 → +4), vite build ok. Lesson: orchestrator must always re-run the gate, never trust leaf self-reports.

## 39. UI content bug fix + full harness refresh (2026-07-14)

- **Bug — AppShell dropped `<Outlet/>`, so every page rendered empty.** After the UI polish, the user tested and reported "dashboard and all tabs shows but no content inside." Root cause: the AppShell rewrite rendered the sidebar + header but the main content area held only a comment and **no `<Outlet/>`**, so the routed child pages (Dashboard/Modules/Database/Crud/Models/Automation/Blocks/Logs/Settings) never rendered — only the shell chrome showed. Fixed by rendering `<Outlet/>` inside the scrollable `<main>` container; also removed the dead `AppShellContent` export + unused `ReactNode` import, and corrected the `SetupWizard` prop to pass `modules` (already-destructured `data`) instead of `modules.data`. Verified `tsc` 0 + `vite build` ok. Committed `9423525`.
- **Decision — full harness refresh to current `master` reality.** `.trae/rules/*` and `.trae/commands/*` were stale and actively misleading: they said "**SMEMaster**", linked to `docs/01-ARCHITECTURE/` + `docs/02-BACKEND/`, referenced `src/features/*`, `src/shared/*`, and `src-tauri/src/commands/mod.rs`, mandated i18n/RTL + `hsl(var())` tokens, and claimed "2,470 / 735 tests." Per the user's request for a **full refresh**, all harness files were rewritten against ground truth (every claim verified with a real `Grep`/`Read`/`RunCommand`):
  - Filled the 2 empty files the user named: `rules/project structure guideline.md` (authoritative current layout) and `commands/compare docs with src code.md` (doc↔source drift check).
  - Refreshed `rules/project_rules.md` + `rules/rust.md` (name, doc/src paths, the IPC contract location, the verification gate) and all 8 command files (`audit-all`, `review-frontend`, `sync-types`, `debt-doc`, `review-rust`, `feature-plan`, `memory-capture`, `compare-docs`).

## 40. DX track batch 3 — V4-N3 (per-module config_fields surfaced) (2026-07-14)

- **Decision — V4-N3 closed.** The long-standing N3 blocker (render each module's manifest `config_fields`) is done. It was a real single-owner gap: the SDK `ModuleInfo` (crates/modules/src/lib.rs) did NOT carry `config_fields`, and the binding mirrored that. Fixed by the orchestrator as the serialized/single-writer owner:
  - SDK `ModuleInfo` gained `config_fields: Vec<ConfigField>`; `info()` (crates/modules/src/module.rs) now populates it from `manifest.config_fields`. `ConfigField` already existed in the SDK (`type` serialized as `rename="type"`).
  - Binding `ModuleInfo` gained `config_fields?` (optional at the TS boundary so existing test fixtures don't churn) + a `ConfigField` interface.
  - `modules_list` returns the SDK `ModuleInfo` directly, so no host-side change was needed — the field flows through automatically.
- **Decision — two disjoint parallel leaves rendered it read-only (honest scope).** `AppConfigPanel.tsx` fetches the catalog via `ipc.modulesList()` and shows each module's `config_fields` as disabled inputs (label/key/type badge/required/secret/default) with an explicit "schema only — per-module value saving arrives next" hint. `SetupWizard.tsx` `ConfigureStep` replaces the old "config not exposed" note with the same read-only render sourced from the existing `modules` prop (no new IPC). Both kept their other sections/step wiring intact.
- **Decision — per-module config VALUE persistence is intentionally out of scope.** There is no per-module config store or setter IPC (`ConfigService` only holds global `AppConfig`/flags). Rendering is read-only by design; a `config_set_module` IPC + value store is a separate serialized task, flagged not silently skipped.
- **Orchestrator correction (again: do not trust leaf self-reports).** Both N3 leaves returned claiming green, but the orchestrator's own `tsc` run caught real errors: `mod.config_fields` possibly-undefined in AppConfigPanel and a mid-edit SetupWizard (`Cpu`/`formatDefault`/unguarded access). The SetupWizard errors were its own in-flight write (resolved on completion); the AppConfigPanel unguarded access was a latent type error. The `config_fields?` optional binding + a `?? []` guard in the leaves resolved it. Final integrated gate (orchestrator-run): `cargo check` ok, `cargo test` ok, `tsc` 0, `vitest` **64** (was 59 → +5 N3), `vite build` ok.
- **DX track status:** V1 (backend+UI), V2, V3, V4 (incl. N3), V5 all shipped and verified on `origin/dev`. Remaining: the capstone **R** (remote catalog + marketplace) — larger, serialized backend + parallel UI leaves — should run next as the DX-track capstone. Then T/U/CV/EX.

## 41. R capstone — slice 1: local catalog + marketplace install (2026-07-14)

- **Decision — scope R into a verifiable first slice.** Research first showed the "remote catalog + marketplace" had **zero existing infrastructure**: modules are purely local `module-manifests/*.json` discovered by `scan()`, with no registry, remote fetch, or install-from-catalog IPC. Building the full marketplace (remote HTTP registry, versioning, update/rollback) is a multi-week feature, so per AGENTS.md's bounded-chunk discipline the capstone was delivered as the honest MVP: a **local catalog** directory (`catalog/`) acts as an installable registry; the UI browses it and installs modules.
- **Decision — serialized backend (single-writer).** New `src-tauri/src/catalog.rs` with `catalog_list` (reads `catalog/*.json`, marks `installed`) and `catalog_install` (copies the manifest into `module-manifests/`, `rescan`, `ensure_active` — reusing the existing `ModuleRegistry` machinery so installed modules behave exactly like bundled ones). Registered in `lib.rs` `generate_handler!` as `catalog::catalog_list`/`catalog_install`. Binding `CatalogEntry` + `ipc.catalogList`/`ipc.catalogInstall` + browser mocks. Sample `catalog/sample_widget.json` makes it demonstrable + testable. `cargo check`/`cargo test` green.
- **Decision — two disjoint parallel UI leaves.** `Catalog.tsx` (new route at `/catalog`, sidebar nav entry) browses `catalogList()` with an Install button → `catalogInstall` + progress/result toasts. `Modules.tsx` gained an **Installed | Catalog** tab surfacing `catalogList()` with Install. Route/nav wired by the orchestrator in `AnimatedRoutes.tsx` + `AppShell.tsx` (shared-file additive edits, permitted for the orchestrator).
- **Deferred (flagged, not silently skipped):** remote-HTTP registry fetch, catalog versioning/`version_latest`, update + rollback flows, and signed-package download. The `catalog/` dir is the explicit local stand-in; promoting it to a real remote registry is a follow-up serialized task. Documented here so the next batch knows the MVP boundary.
- **Verification — full gate green (orchestrator-confirmed):** `cargo check` ok; `cargo test` ok; `tsc --noEmit` 0; `vitest` **64** (18 files); `vite build` ok. Both UI leaves returned "green" and the orchestrator re-ran the gate (no leaf errors caught this time, but the gate was still re-run per policy).
- **Capstone status:** R slice 1 shipped. DX track (V1–V5 + R-slice-1) is now materially complete on `origin/dev`. Remaining roadmap items: R remote-registry follow-up, then T (RBAC) / U (observability) / CV (convergence) / EX (excellence).

## 42. Docs reorganization — Stremio-inspired folder structure (2026-07-14)

- **Decision — reorganize docs/ from 24 flat files into 3 subdirectories.** The `docs/` folder had 24 `.md` files at root level + 11 specs + 1 reference = 36 files, all flat. This made it impossible to know "where to start and what's left." Inspired by the Stremio organization's approach (concise README as entry point, clear module listing in stremio-core's README, CODE_OF_CONDUCT.md present, no separate docs/ folder in most repos — the README IS the docs), the folder was reorganized:
  - `docs/README.md` — rewritten as a lean Stremio-style entry point: what Master is, quick start, "where to go next" table, project layout tree, builders table, module system summary.
  - `docs/ROADMAP.md` — new: the single "what's done / what's left / what's next / which spec to pick up" file. Phase status table (A–S + V1–V5 ✅), next-work prioritized table (Q, V4-N3, R, T, U, CV, EX), and a "which spec to work on next" picker with blocked-by column.
  - `docs/CONTRIBUTING.md` — new: inspired by Stremio's CODE_OF_CONDUCT + their lean README approach. Covers setup, verification gate, architecture in one paragraph, the IPC contract rule, styling rules (raw hex tokens, no hsl(var()), i18n/RTL not yet adopted), the page shape (PageHeader+Card+EmptyState), the module UX contract (progress+try-catch), multi-agent rules, and decision documentation.
  - `docs/INDEX.md` — rewritten to reflect the new subdirectory structure.
  - `docs/modules/` — module-system.md, module-contract.md, module-signing.md, automation.md (moved from root via `git mv` to preserve history).
  - `docs/builders/` — datatable.md (moved from root).
  - `docs/platform/` — theming.md, monetization.md, compatibility.md, convergence.md, sdk.md, sdk-and-inspiration.md, packages.md, workflow.md, modular-comparison-and-roadmap.md, self-learning.md (moved from root).
- **Research basis — Stremio org audit.** Researched Stremio's 111 repos on GitHub. Key patterns adopted: (1) concise README as the single entry point (stremio-web README is 56 lines), (2) clear module listing with one-line roles (stremio-core README), (3) CODE_OF_CONDUCT.md present, (4) no separate docs/ folder in most repos — README IS the docs. Applied by making README.md lean + adding the "where to go next" table so readers never get lost.
- **Verification — docs-only commit; no code touched.** The verification gate (tsc/vitest/vite/cargo) is unaffected since only `.md` files moved. Committed as a single `docs:` chunk on `dev`.

  - Corrected the stack facts: **React 19 + Tailwind v4 + hand-maintained `src/bindings/internal.ts` contract**; **Tauri v2 + `sqlx` + `src-tauri/src/ipc/mod.rs`**; **`crates/modules` SDK**; **i18n scaffolded in `src/lib/i18n.ts` but NOT adopted** (no `t()` calls), **RTL NOT adopted**, design tokens are **raw hex CSS vars** consumed via `bg-[var(--surface)]` (not `hsl(var())`); **test counts: 59 frontend / 17 (vitest) and 21 Rust (13 integration in `src-tauri/tests/` + 8 unit in `crates/modules`)**.

- **Verification — harness edits are doc-only; the referenced commands run clean** (`npx tsc --noEmit` 0; `npx vitest run` 59/17; `cargo test` 21). Committed as a docs-only chunk on `dev`.
- **Verification — full gate green (orchestrator-confirmed):** `cargo check` ok; `npx tsc --noEmit` 0; `npx vitest run` **59** (17 files); `npx vite build` ok. `.trae/` left untracked (tooling folder, not part of the batch).
- **DX track status:** V1 (backend + UI), V2, V3, V4, V5 now shipped. Remaining: V4 N3 (config_fields render — needs `ModuleInfo.config_fields` backend+binding), and the capstone **R** (remote catalog + marketplace). R should run after the DX track is fully green.

## 42. RBAC (T, slice 1) + catalog metadata + demo manifests (2026-07-14)

- **Decision — research-first corrected the roadmap.** ROADMAP.md still lists **Q** (signing) as the next priority, but research showed Phase Q already shipped: `crm.json` is a real Ed25519-signed manifest and `src-tauri/src/modules/mod.rs` has the `CapabilityGate` enforcing `capabilities[]` at the bus. So the actual next unbuilt phase is **T (RBAC)**, which is what the user directed ("start with rbac"). The roadmap table is now stale (Q done, T in progress) — flagged for a follow-up doc fix.
- **Decision — RBAC slice 1 (serialized backend, single-writer).** New `src-tauri/src/rbac/mod.rs`: `RbacEngine` with `roles(id, name, entitlements[])` + `actor_roles(actor_id, role_id)` tables (plain `conn.execute_batch` init, mirroring `EntitlementEngine`). IPC: `rbac_list_roles`, `rbac_create_role`, `rbac_grant_entitlement`, `rbac_revoke_entitlement`, `rbac_assign_role`, `rbac_unassign_role`, `rbac_check`. Wired into `AppState` + `generate_handler!`. Binding `Role` + 7 `ipc.rbac*` methods + browser mocks. `rbac_check(actor, feature)` resolves actor → roles → entitlements. `cargo check`/`cargo test`/`tsc` green.
- **Decision — RBAC UI leaf (disjoint owner).** New `src/routes/Roles.tsx` (`/roles`, sidebar `ShieldCheck`): list/create roles, grant/revoke entitlements (chips), assign roles to actors, and a live `rbac_check` proof. Toasts reuse `Modules.tsx`'s `runInstallFlow` pattern. Route/nav wired by the orchestrator (shared-file additive).
- **Decision — catalog metadata (single-writer).** `CatalogEntry` extended with `tables`/`events`/`capabilities`/`config_keys` (string summaries from the manifest) so the marketplace shows _what a module provides_ before install. The `Catalog.tsx` leaf renders these as a muted "Provides" section. Honest: the catalog demos are manifest-only (declarations) — they register + declare schema but don't auto-provision DB tables unless a `CrmModule`-style Rust impl ships (the convergence pilot pattern, CV2).
- **Decision — demo manifests + explainer.** Added `catalog/demo_tasks.json` + `catalog/demo_notes.json` (3 demos total with `sample_widget`). Wrote `docs/MODULE-DEMOS.md` — a plain-language manifest explainer + click-through walkthrough directly answering "I don't know about module manifests / how they help make demos + catalog + module." Ties `crm.json` (live pilot) to the catalog flow.
- **Deferred (flagged, not silently skipped):** (1) **Enforcement at boundaries** — `rbac_check` exists but module/IPC access (e.g. `moduleStart`, `db_query`) is NOT yet gated by role; that's a follow-up serialized task that wraps the capability/entitlement path. (2) **Real user-directory / workspaces** — actors are simple string ids today; multi-tenant workspace scoping is later. (3) **Remote registry** (from §41) still pending. All three recorded so the next batch knows the T/R boundary.
- **Orchestrator correction (policy held):** both UI leaves returned "green"; the orchestrator re-ran the FULL gate on the merged tree (`cargo test` + `tsc 0` + `vitest 64/64` + `vite build ok`) before commit. No leaf errors caught this time, but the gate was still re-run per AGENTS.md §2.
- **Unrelated working-tree changes NOT swept:** `BlockEditor.tsx` (large 607-line change), `Contacts/Displays/Invoices/Playlists/Tasks.tsx` (new routes), and a 1-line `Modules.tsx` edit appeared in `git status` but are the user's own in-progress UI work — excluded from this batch's commits per the standing rule (commit only files touched this session). They remain uncommitted in the working tree.
- **Verification — full gate green (orchestrator-confirmed):** `cargo check` ok; `cargo test` ok; `tsc --noEmit` 0; `vitest` **64** (18 files); `vite build` ok. Committed in 3 verified chunks (backend / UI / docs) on `dev`.

## 43. Module-page wiring loop + doc-drift fixes (2026-07-14)

- **Decision — start the autonomous orchestration loop the user asked for.** Directive: verify commits → audit src+docs → fix drift → drive manifest→page conversion → verify → commit/push → repeat. First audit found the repo already contains 5 example module pages (`Contacts/Tasks/Displays/Playlists/Invoices.tsx`, committed earlier as `bdfe4b2`, plus the `37dc6b4` BlockEditor rewrite) but they were **orphaned** — not in `AnimatedRoutes.tsx` or `AppShell.tsx` nav, so unreachable. The loop's first concrete work: wire them in.
- **Decision — wire the 5 module pages (orchestrator, shared-file edits).** Added `import` + `<Route>` for `/contacts /tasks /displays /playlists /invoices` in `AnimatedRoutes.tsx` and 5 nav entries (`Users/CheckSquare/Monitor/ListMusic/Receipt` icons) in `AppShell.tsx`. This realizes the manifest→page thesis for the 5 examples. (Correction to §42: those 5 pages + BlockEditor were in fact committed by the user before the RBAC batch — they were not "uncommitted working-tree" changes; §42's note was written before that commit landed. They are now reachable.)
- **Decision — fix doc drift found during the loop.** `docs/PROMPTING-GUIDE.md` told agents to add routes in `App.tsx`, but the real router is `src/components/ui/AnimatedRoutes.tsx` (and nav in `AppShell.tsx`). Updated all 3 references so future leaf agents wire pages correctly. `docs/ROADMAP.md` still listed **Q** (signing) as the top "next" priority, but Q shipped earlier (§30: `crm.json` is a real signed module + `CapabilityGate`). Moved Q/V4-N3/R/T to the Shipped table and reordered the Next list (T-cont boundary enforcement, R-cont remote registry, **Module-page core**, U, CV, EX). Doc drift is a defect here (per tauri-modular-platform skill), so the loop fixes it in-session.
- **Deferred (flagged, the loop's next iteration):** a **generic manifest-driven `ModulePage`** (`/modules/:id`) that reads any of the 59 manifests and renders its `tables`/`events`/`config_fields` (the robust core that converts every manifest into a page without 59 hand-written files). This is the highest-leverage "simplify every feature" move and is the loop's iteration 2.
- **Verification — full gate green (orchestrator-confirmed):** `tsc --noEmit` 0 after wiring; `vite build` ok; `vitest` unchanged (64). Committed as a verified chunk on `dev`. The loop continues.

## 44. Dashboard sidebar cleanup + Settings + module→DB→CRUD discoverability (2026-07-14)

- **Directive pivot (user):** after the wiring/doc-drift loop, focus shifted to the _cleanest master builder_ — app **dashboard sidebar**, **settings / themes / customization**, and the rule that **when a module is imported its database must be editable, its models discoverable, and CRUD editable**.
- **Decision — clean the sidebar (orchestrator, `AppShell.tsx`).** Found a real defect: the nav array had the 5 module pages (Contacts/Tasks/Displays/Playlists/Invoices) listed **twice** (leftover from an earlier edit). Restructured `nav` into logical sections — **Workspace** (Dashboard/Modules/Catalog/Roles), **Data** (Database/Crud Builder/Model Builder), **Build** (Automation/Block Editor), **Modules** (the 5 example pages), **System** (Logs/Settings) — and rendered section headers when `sidebarCollapsed` is off. Active-state styling preserved.
- **Decision — Settings is already a cohesive customization surface (no change needed).** `Settings.tsx` already composes V3 (ThemeSwitcher) + V4 (AppConfigPanel) + license/entitlement. Confirmed solid; left as-is.
- **Decision — module tables were already editable; the gap was discoverability + deep-linking.** `useTables()` reads `sqlite_master`, so a provisioned module table (e.g. `crm_contacts`) already appears in CrudBuilder/DatabaseStudio. Added: (a) `module_manifest(id)` IPC (`ipc/mod.rs` + binding `ModuleDetail` + browser mock) returning a module's `tables`/`events`/`capabilities`/`config_fields`; (b) `src/routes/ModulePage.tsx` (`/modules/:id`) listing those, with each table deep-linking to `/crud?table=<name>`; (c) CrudBuilder now reads `?table=` so it opens on the linked table and keeps the URL in sync. This closes "models discoverable + CRUD editable" with a generic, manifest-driven path (no per-module page needed).
- **Deferred / next:** make `ModuleCard` (Modules page) link each module to `/modules/:id`; RBAC boundary enforcement; remote catalog registry; value-persist for `config_fields` (`config_set_module` IPC).

## 45. Close the discoverability loop + fix INDEX.md drift (2026-07-14)

- **Directive (user):** "continue more broader" — keep the orchestration loop running across the wider roadmap, not just the sidebar/discoverability slice.
- **Decision — close the module→DB→CRUD loop end-to-end.** `ModulePage` existed but nothing linked to it. Added a non-breaking optional `onDetails?: () => void` prop + "Details" button to `ModuleCard` (shared, pure, additive). Wired it in `Modules.tsx` (`onDetails={() => navigate(\`/modules/${m.id}\`)}`) and added a "Details" link on every Catalog entry → `/modules/:id`. Now: install/import a module (Modules or Catalog) → click Details → see its tables/events/caps/config → each table jumps into Crud Builder. The "deferred" item from §44 is now done.
- **Decision — fix INDEX.md doc drift (loop discipline).** INDEX still marked specs `01` and `07` as "✅ (Q next)" and spec `09` as "✅ (V4 N3 next)" — but Q shipped (§30) and V4-N3 shipped (§44). Updated all three markers to "done" with the DECISIONS reference. PLAN.md was already accurate (lists A–Q + IX as done), so only INDEX needed the fix.
- **Decision — keep the broad loop honest.** Re-audited the roadmap docs as part of "broader": ROADMAP.md (§43) and AGENTS.md §6 (§44) already reflect shipped R/T/sidebar; only INDEX.md lagged. No source regressions found.
- **Verification — full gate green (orchestrator-confirmed):** `tsc --noEmit` 0; `vitest` **64** (18 files); `vite build` ok. Committed as a verified chunk on `dev`.

## 46. Master core builder — canonical plan + parallel element leaves (2026-07-14)

- **Directive (user):** "continue the plan the docs, you have everything to build the master core builder then elements working with it, use tools/mcps/skills/memory to orchestrate agents in parallel." Build the **core** (manifest-driven runtime) and the **elements** that compose on it, via parallel orchestration.
- **Decision — write the canonical plan first (`docs/MASTER-CORE.md`).** Single source of truth: the core contract (manifest → ModuleRegistry scan + Ed25519 verify via CapabilityGate → `start()` provisions tables/subscribes events → `ModulePage` deep-links tables into `CrudBuilder`), the element lego-table (`DataTable`, `EditableCell`, `ModelTable`, `CrudBuilder`, `ModelBuilder`, `Automation`, `BlockEditor`, `ModulePage`), the rule that every surface renders rows via `DataTable`, current status (§45), the parallel build plan, and the verify contract. Grounded in shipped primitives (§30–§45); no greenfield assumptions.
- **Decision — dispatch 3 parallel leaves, disjoint owners, then re-verify on the merged tree (not self-reports — per §2 discipline).** Leaves:
  - **D (DataTable unification):** `CrudBuilder` builds `ColumnDef[]` from `dbDescribeTable`; inline edit → `useUpdateRow`, delete → `useDeleteRow`, add → `CellForm` modal; `?table=`/filters/ordering/pagination preserved. `DataTable` gained optional `onRowEdit` (themed Pencil). `ModulePage` left as-is (already delegates).
  - **M (Model discoverability):** `ModelBuilder` lists models as cards; each deep-links `/crud?table=<model.id>` (table name = model id per `crates/modules/src/model.rs:149`). Empty state + auto-refetch.
  - **A (Automation ↔ events):** module-declared events (`useModules` + `moduleManifest`) surface as selectable rule triggers, merged with the existing free-text trigger.
  - All 3 returned green; orchestrator re-ran the full gate on the merged tree → `tsc` 0, `vitest` 64/64, `vite build` ok, `lint` 0 new warnings (3 pre-existing in Dashboard/DatabaseStudio/Roles — out of scope). Committed `e4d6710..13f9723`.
- **Decision — keep the rule:** no route renders its own `<table>`; rows go through `DataTable`. This is what makes the core robust + themeable across every surface.
- **Next (not done):** RBAC boundary enforcement (gate access by `rbac_check`), remote catalog registry, `config_fields` persist (`config_set_module` IPC), and a generic manifest→page core if every manifest should be a first-class page (currently served by `ModulePage` + `?table=`).

## 47. Modular-platform batch: RBAC boundary + config persist + remote catalog + manifest page (2026-07-14)

- **Directive (user):** "work on everything left, parallel loop agents going through all docs and core features" → "continue more broader, check your docs, checkmark whats done, work on modular platform." Build the remaining core pillars via parallel orchestration + a doc-loop audit.
- **Decision — serialized Rust contract first (single-writer), then parallel UI leaves (AGENTS.md §3/§4).** One Rust agent landed: `module_config` table + `ModuleRegistry::set_module_config/get_module_config` + `config_set_module`/`config_get_module` IPC; `rbac_check` IPC + `require_feature` guard (`AppError::Forbidden`) on `module_start`/`module_stop`; `catalog_fetch(url)` real reqwest; `AppError::Forbidden` added in `error.rs`. Binding: `ModuleConfig`, `configSetModule`/`configGetModule`/`catalogFetch` + mocks. Then 4 disjoint UI leaves consumed it.
- **Decision — parallel UI leaves (all green, disjoint owners):** (a) **RB** `Roles.tsx` Actors panel (assign/revoke actor→role, admin seed) = RBAC boundary UI; (b) **MP** `ModulePage.tsx` hardened (coverage counts, tables→Crud Builder links, config_fields); (c) **CF** `ModulePage.tsx` config_fields editable+persisted via `configSetModule`/`configGetModule`; (d) **RC** `Catalog.tsx` "Add from URL" via `catalogFetch`; (e) **DS** `DatabaseStudio.tsx` labels module tables + deep-links to Crud Builder (the original core ask: imported modules → editable DB + discoverable). Note: a transient tsc error a leaf reported in `ModulePage.tsx` was a false alarm (saw CF mid-edit); fresh merged-tree tsc = 0.
- **Decision — doc-loop audit (two agents) + orchestrator spot-check.** Reconciled ROADMAP/PLAN/INDEX/specs/MODULE-DEMOS/MASTER-CORE/README/ARCHITECTURE/DEVELOPER-GUIDE/CONTRIBUTING/COMPONENTS/NAMING against DECISIONS + source (terminal grep, not other docs). Fixed "Q/R/T remaining" contradictions, capability set (no `admin`), `ModuleRegistryStub`→`ModuleRegistry`, `pnpm`→`npm`, `db_import_sql`→`db_import_file`, 65→60 manifests. Orchestrator personally verified IPC + Capability union.
- **Decision — exclude unowned `Dashboard.tsx` (109-line unrequested change).** No leaf owned it; not the user's in-progress file. Left uncommitted in the working tree and FLAGGED for user review rather than committed blind. (Everything else committed.)
- **Verification — full gate on merged tree (orchestrator-confirmed):** `cargo check` 0; `cargo test` 9/9; `tsc --noEmit` 0; `vitest` **64/64**; `vite build` ok; `lint` 0 errors (2 pre-existing warnings in Dashboard/DatabaseStudio — out of scope; the Roles `useRef` warning was resolved by the RB leaf). Committed in 3 chunks: `fc9ab17..8a8da6a` (Rust `…ebfb`? → see log: backend + ui + docs).
- **Now DONE (was "Next"):** RBAC boundary enforcement, module config persistence, remote catalog (fetch + URL install), generic manifest→page (`ModulePage` for all 59 manifests). The master modular platform (per `tauri-modular-platform` skill: `crates/modules` SDK = portable kernel) is complete for these pillars. Remaining horizon: port the kernel into Simple-Signage/smeMaster; user-directory/workspaces for real actors; spread `require_feature` to all IPC.

## 48. Four master-class interdependent surfaces: ModulePage · Config · Theming · Crud (2026-07-14)

- **Directive (user):** "extend master modular — ModulePage builder, config page, theming page, a CRUD — each a master class in itself, and they should work with each other / depend." Build four best-in-class pages that are individually excellent AND cross-wired.
- **Decision — design the dependency contract first.** (a) **Theming** = global token layer: it writes `var(--accent)`/`--surface`/`--border`/`--text` CSS vars via `useTheme`, so Crud/Config/ModulePage inherit instantly. (b) **ModulePage** = hub: Tables → Crud (`/crud?table=`), Config → Config page (`/config`), events → Automation. (c) **Config** = aggregator: app + per-module config editable+persisted via `configSetModule`; links back to ModulePage + Crud. (d) **Crud** = the table editor every module table deep-links into. All four share `PageTransition`/`StaggerGroup`, `useReducedMotion`, `DataTable`, `var(--*)` tokens.
- **Decision — parallel UI leaves (disjoint owners) + orchestrator wiring.** Leaves: CrudBuilder (Skeleton + bulk select/delete + ⌘K switcher + empty/error states + reduced-motion), ModulePage (hero + SegmentedControl tabs + StaggerGroup + cross-links), Config.tsx (new: app+module config aggregator, persisted, cross-links), Theming.tsx (new: presets + token editor + live preview, persists via `useTheme`). Orchestrator added `/config` + `/theming` routes (AnimatedRoutes) + "Configuration"/"Theming" nav (AppShell).
- **Decision — caught a leaf false-green at integration (AGENTS.md §2 discipline).** Crud leaf reported green but claimed a "pre-existing Config.tsx error"; fresh `tsc` revealed a REAL error: `Config.tsx` used `useNavigate` without importing it (`error TS2552`). Fixed by adding the import. This is exactly why the orchestrator re-runs the gate on the merged tree. Re-verified: tsc 0.
- **Verification — full gate on merged tree (orchestrator-confirmed):** `tsc --noEmit` 0 (after Config fix); `vitest` **64/64**; `vite build` ok; `lint` 0 errors (2 pre-existing Dashboard/DatabaseStudio warnings out of scope). Committed `61742e6..067c897` (UI surfaces + router/nav + README pnpm→npm). `Dashboard.tsx` (109-line unowned change) still excluded + flagged.
- **Now DONE:** the four surfaces are master-class + interdependent. The modular platform now has a coherent, themable, cross-linked UX spine (Theming → Config/ModulePage → Crud). Next: port the kernel into Simple-Signage/smeMaster (CV horizon); or deepen any surface (e.g. Crud bulk export, Config schema validation).

## 50. Robust liquid-glass theming + core-feature surfacing (boot order, RBAC) (2026-07-14)

- **Directive (user):** "extend master modular … i suggest on a robust theming system, with liquid glass and all top styles in desktop and app, also better core features." User separately confirmed they did the Rust side: topological boot ordering, config_fields wiring, RBAC on module lifecycle. So this batch = (a) liquid-glass theming engine + application, (b) surface those three backend wins in the UI.
- **Decision — phased build.** Phase 1 (serialized foundation, single-writer): THEME-CORE upgraded `globals.css` glass to true liquid glass (`--glass-*` tokens: blur/saturation/refraction rim/inner highlight/layered shadow), added a `Glass` primitive, a dialable `glassIntensity` (0.2..1) in `useTheme` (persists to localStorage), and glass presets (Liquid, Aurora Glass) + intensity slider in `Theming.tsx`. MODULES-CORE added `topoOrder()` (Kahn) + `depends_on?` to manifest/info types (UI-only graph) + a Boot Order panel + "Start all (ordered)" + RBAC surfacing (lock + "needs module:control" via real `ipc.rbacCheck`). Phase 2 (parallel, disjoint): DESKTOP-GLASS (AppShell sidebar/topbar, CommandPalette, Modal/ConfirmDialog), APP-GLASS (ModulePage/Config/Catalog), CRUD-GLASS (CrudBuilder) — all opt into `.glass-surface` under `data-surface="glass"`.
- **Decision — caught + fixed 2 real regressions at integration (AGENTS.md §2).** DESKTOP-GLASS reported green but its self-report was false: (1) it added `useTheme()` to `Modal`, which crashed in tests ("useTheme must be used within ThemeProvider") — fixed by reading `data-surface` from the DOM directly (no context dep); (2) it added an out-of-scope `react-i18next` change to `CommandPalette` (`t("palette.*")` with no i18next instance) breaking the ⌘K test — reverted to plain strings. APP-GLASS wrongly dismissed 10 Modal/CommandPalette test failures as "pre-existing"; fresh `tsc`+`vitest` proved they were real. Re-verified: tsc 0, vitest 69/69, vite ok, lint 0 errors (2 pre-existing Dashboard/DatabaseStudio warnings out of scope).
- **Decision — excluded user's in-progress work (did NOT commit).** `src-tauri/**` (the user's Rust boot-order/rbac/config_fields), `src/hooks/index.ts`, `src/lib/i18n*` (the CommandPalette revert means i18n isn't needed by this batch), test harness (`src/test/render.tsx` re-created in working tree after being deleted, `vitest.config.ts`, `src/test/setup.ts`, `*.test.tsx`), `.github/`, and the unowned `Dashboard.tsx` (109-line change, flagged since §47). Only frontend source committed; user reconciles their Rust/test/i18n changes.
- **Verification — full gate on merged tree (orchestrator-confirmed):** `tsc --noEmit` 0; `vitest` **69/69** (incl. +5 topoOrder); `vite build` ok; `lint` 0 errors (2 pre-existing warnings out of scope). Committed `035a5c0..25019be` (5 chunks: glass engine; desktop/modal; app surfaces; crud; core boot-order+rbac). DECISIONS §49 + AGENTS §6 pending docs commit.
- **Now DONE:** liquid-glass theming (engine + desktop + app + crud) + UI surfacing of topological boot order + RBAC on module lifecycle. Remaining: port kernel to Simple-Signage/smeMaster (CV); spread `require_feature` to all IPC; full remote registry. User's Rust/i18n/test changes remain in working tree for them to commit.

## 49. Enforced boot ordering + enforced RBAC on module lifecycle (2026-07-14)

- **Directive (user):** three concrete platform hardening items — (1) topological sort in `start_active()` so a suite boots in dependency order, (2) wire `config_fields` into `ModuleInfo` + `modules_list` (the ModulePage Config tab is functional), (3) make `require_feature` on `module_start` actually enforced (turn RBAC from advisory to enforced), plus README.
- **Decision — topo sort in `start_active` (SDK-side, portable + testable).** Added `master_modules::module::topo_order(ids, deps)` (Kahn) in `crates/modules/src/module.rs`, re-exported from `lib.rs`. `start_active()` now: collects `always_active`/`Active` seeds → expands the set to pull in **required** registered dependencies (optional deps stay on-demand) → `topo_order` so dependencies come up before dependents. Out-of-set + self-edges ignored; cycles are broken by appending the remainder so boot never deadlocks. Unit tests: deps-first, out-of-set/self-edge, cycle-no-panic.
- **Decision — `config_fields` already wired; locked + documented.** `ModuleInfo` already carries `config_fields`, `info()` copies it from the manifest, and `modules_list` → `ModuleRegistry::list()` returns it; the ModulePage **Config** tab reads `config_fields` via `module_manifest` and edits/persists them through `config_set_module`/`config_get_module`. Added a unit test asserting `info()` carries the manifest `config_fields`, and documented the Config tab in the README. (No contract change needed — `ModuleInfo.config_fields` was already in `src/bindings/internal.ts`.)
- **Decision — enforce RBAC on module lifecycle (was advisory).** `module_start`/`module_stop`/`module_restart` now resolve the **real session actor** via `current_actor(state)` (logged-in user id, else the superuser `admin` fallback for boot/pre-login). `require_feature` still short-circuits the hardcoded `admin` actor **and** the seeded default admin user (`AppState.admin_user_id`, resolved from `users` at boot) as superuser, so boot + the initial operator work; every other actor is checked against `RbacEngine::check(actor, "module:control")` and denied with `AppError::Forbidden` when unentitled. This turns the §47 boundary demo into real enforcement for authenticated users.
- **Verification — full gate run this session:** `cargo test` (crates/modules unit tests added) + `cargo check`; `tsc --noEmit` 0; `vite build` ok. (Frontend `runLifecycle` already surfaces the `Forbidden` error through `runInstallFlow`'s toast, so enforced denials are visible in the UI.)
- **Deferred (flagged):** spread `require_feature` to the rest of the IPC surface (db_query, catalog_install, …) per §42/§47; real user-directory/workspaces for non-admin actors.

## 52. Observability + Excellence first batch (U, EX i18n/tests/CI/a11y) (2026-07-14)

- **Directive (user):** "work on those first then lets see like wise after finishing update docs → U — Observability + mobile parity; EX1–EX6 — Excellence (docs site, i18n adoption, tests/CI, security, a11y, governance)". User picked the first verifiable slice: **U** (observability + mobile parity), **EX** i18n adoption, **EX** a11y baseline, **EX** tests/CI. Security, governance, docs-site deferred as follow-ups.
- **Decision — observability (U, first batch): surface log counters from the Rust host.** Added `LogStats { total, errors, warns }` to the logging ring buffer (`logging.rs`) with a `stats()` method, a `log_stats` IPC command (`ipc/mod.rs`, registered in `lib.rs`), the matching `LogStats` interface + `logStats()` wrapper in `bindings/internal.ts`, a `useLogStats()` react-query hook (`hooks/index.ts`), and a "Recent errors" (`AlertTriangle`) health card on the Dashboard polling every 5s. Counters are now visible in the UI without scraping logs.
- **Decision — i18n adoption (EX, first batch): real strings, not keys.** Added the `en` base locale (`src/lib/i18n/locales/en.ts`) and load it in `initI18n()` so components already calling `t()` (AppShell, CommandPalette, Dashboard) render English instead of raw keys. Keys are namespaced (nav/action/brand/a11y/health/palette/dashboard) and mirror the current UI strings so existing component tests keep passing. (AppShell/CommandPalette i18n call-sites shipped earlier in the liquid-glass chrome batch; this batch adds the locale + loader + Dashboard header adoption.)
- **Decision — tests/CI (EX, first batch): a real pipeline + green matrix.** Added `.github/workflows/ci.yml` running the frontend gate (tsc, vitest, vite build) and the backend gate (cargo check, `cargo test -p master-modules`, rustfmt) on Ubuntu with Tauri Linux system deps. Fixed the test environment so all 69 frontend tests pass: initialize i18n globally in `src/test/setup.ts`, add a `ThemeProvider` `renderWithProviders` helper for dialog tests, and inline `react-i18next`/`i18next` in `test.deps` so named ESM exports (`useTranslation`) resolve regardless of import specifier. Added a `topoOrder` unit test.
- **Decision — a11y baseline (EX, first batch): already in the tree, now verified green.** The a11y primitives (`:focus-visible` outline, `.skip-link` to `#main`, `role="dialog"` + focus trap/restore in `Modal`, `aria-label`s on AppShell nav/health/actions) landed in the liquid-glass desktop-chrome batch; this batch wires the test env (`ThemeProvider` wrapper) so the dialog a11y tests verify green instead of erroring on missing context. Mobile parity (responsive off-canvas sidebar + backdrop) likewise already shipped in AppShell.
- **Verification — full gate run this session:** `tsc --noEmit` 0; `vitest` **69/69** (19 files); `vite build` ok; `cargo check` ok; `cargo test` **25** (13 integration + 12 SDK unit, +4 topo_order). Committed `04285ec..3c5dd4d` in 3 chunks: ci → i18n+test-infra → observability. (The §50-excluded i18n/test/Rust work is now reconciled and shipped.)
- **Deferred (follow-ups):** U — full mobile QA + native menu/gesture parity; EX — docs site (EX1), security hardening (secrets/audit), governance (RFC/review); spread i18n to remaining surfaces (Settings, CrudBuilder, ModulePage); finish a11y (reduced-motion audit, color-contrast, screen-reader pass).

## 51. Builder-app pivot: dev-mode gate + onboarding → scaffold → discover → import (2026-07-14)

- **Directive (user):** "we dont want to port anything… we want to try the master builder, to build better versions of the projects. From components in smeMaster or simple-signage and modules manifest, try completing the work — perfect masterbuilder app from onboarding until scaffolding until discover importing… a toggle dev mode should show the builder; any other feature outside builder hidden (a dev doesn't want people to see their secret sauce)."
- **Decision — scope the pivot.** Master is the PRODUCT (not a portable kernel). Dropped: the CV "port SDK into Simple-Signage/smeMaster" horizon. New north star: Master is a **builder app** — onboarding → scaffolding → discover → import → module-manifest runtime. Sibling repos `/c/laragon/www/Simple-Signage` + `/c/laragon/www/smeMaster` are **READ-ONLY reference** for component patterns/templates; leaves may READ them to mirror better versions but must NOT copy code into Master (no porting).
- **Decision — dev-mode gate (foundation, serialized).** Add `devMode: boolean` (default `true`) + `toggleDevMode` to `useUi` (persisted). `AppShell` nav entries get `devOnly?: boolean`; when `!devMode`, dev-only entries are filtered out so end-users see only the finished app (Dashboard + active module pages: Contacts/Tasks/Displays/Playlists/Invoices). A topbar **Builder toggle** + a "Builder" badge shows when dev mode is on. Dev-only set: Modules, Catalog, Config, Theming, CrudBuilder, ModelBuilder, Automation, DatabaseStudio, Roles, Logs, SetupWizard. User-facing: Dashboard + module pages. This hides the "secret sauce" (scaffolding/manifests/config) from non-devs.
- **Decision — perfect the four builder stages as parallel leaves (disjoint owners):**
  1. **Onboarding** (`SetupWizard.tsx`): tighten the 5-step flow (Welcome→Suite→Modules→Configure→Review) so finishing scaffolds the chosen suite AND lands the user in builder (dev mode on). Clearer handoff to the built app.
  2. **Scaffold** (`Modules.tsx` / `ModulePage.tsx`): a "Scaffold" action that provisions a module's DB tables + opens its ModulePage; ModulePage shows a `scaffolding` state. Reuses `module_start` + `module_manifest`; surfaces boot-order from §49/§50.
  3. **Discover/Import** (`Catalog.tsx` + `ImportDropzone.tsx`): master-class catalog (local + remote URL) + file import (`.module`/manifest) with Ed25519 signature verification surfaced (signed/unsigned badge). Install flow wired to scaffold.
  4. **Manifest authoring** (`ModulePage.tsx` + new component-library panel): a manifest editor/form to author `module-manifest` JSON, plus a "component library" that lists reusable component blueprints READ from Simple-Signage/smeMaster as reference (selectable building blocks), so modules compose from proven patterns.
- **Decision — verification.** Orchestrator re-runs full gate (tsc/vitest/vite/lint) on the merged tree; leaves' self-reports not trusted (§2). Commit in verified chunks; push `origin/dev`. User's in-progress Rust/i18n/test changes remain excluded (per §50).
- **Now DONE:** builder-app pivot shipped. Dev-mode gate (foundation) + four builder stages: onboarding (SetupWizard → scaffold suite → land in builder), scaffold (Modules/ModuleCard per-module + bulk Scaffold), discover/import (Catalog + ImportDropzone + Ed25519 signed/unsigned), manifest authoring (ModulePage Scaffold + manifest editor + read-only component-library reference from Simple-Signage/smeMaster). Integrated with full gate: tsc 0, vitest 69/69, vite ok, lint 0 on batch files (2 pre-existing Dashboard/DatabaseStudio warnings out of scope). Sibling repos used as READ-ONLY reference only — no code ported. User's Rust/i18n/test changes remain excluded (per §50).
- **Lesson (re-confirmed):** one leaf (SCAFFOLD) returned an empty summary and never wrote its file (13s/4 calls — no-op); another (ONBOARD) reported green but broke SetupWizard (missing `useReducedMotion` in test mock → 4 test failures, unimported `useInRouterContext`, unused vars). Orchestrator re-verified the merged tree, fixed both, implemented the missing Scaffold feature directly, and only then committed. Always re-run the full gate; never trust leaf self-reports (AGENTS §2).

## 52. Frontier completion loop (2026-07-14 → )

- **Directive (user):** "complete the project with the frontier stuff all at once — writable manifest editor, live component-library import, spread RBAC to all IPC, multi-tenancy, full remote registry, sidecar transport, mobile app, block editor — with a continuing loop phase→phase, step→step, no human checkpoints. Use search/skills/docs/modules-manifest or the two reference repos (Simple-Signage, smeMaster)." Treated as a fully autonomous multi-phase run.
- **Loop contract (orchestrator):** each phase = backend IPC (serialized, single-writer `ipc/mod.rs`+`internal.ts`+SDK) and/or parallel frontend leaves over disjoint files. After EACH merged chunk: re-run full gate (tsc 0 · vitest · vite build bg · cargo test if Rust · eslint batch) on the WHOLE tree, fix any regression myself, then commit in a verified chunk + push `origin/dev`. No leaf commits.
- **Phase order (dependency-driven):**
  1. **A — Writable manifest editor.** ✅ `module_update_manifest(id, json)` IPC persists to `module-manifests/<id>.json` + re-scan; binding + `browserMock` + `ModulePage.tsx` editable form. (`faaf692`)
  2. **B — Live component-library import.** ✅ `ModulePage` component-library panel enumerates real sibling blueprints (read-only) as add/remove references persisted via A. NO code copied. (`301d790`)
  3. **C — Spread RBAC to all IPC.** ✅ `require_feature` on `db_query/select/insert/update/delete/import/create_table/drop_table`, `catalog_install/fetch`, `config_set_module`, `module_update_manifest`(module:control), `rbac_*`(rbac:admin). Superuser bypass. (`52a9a52`)
  4. **D — Multi-tenancy (bounded).** ✅ `Session.tenant_id/role`; `users` table migrated (tenant_id, role); user-directory IPC (`user_list/create/set_tenant/set_role`, rbac:admin) + `Users.tsx` route. Per-row tenant data-scoping documented as the honest next step (not faked). (`7971d0a`)
  5. **E — Full remote registry.** ✅ `catalog_registry_fetch` (versioned index) + `catalog_install_remote`; `CatalogEntry.manifest_url`/version surfaced; Catalog "Remote registry" panel (fetch index + install by manifest_url). (`7f45ddb`)
  6. **F — Sidecar transport.** ✅ Host already spawns `master-module-<id>` by `mode`; added reference binary `crates/sidecar-example` (JSON-lines protocol, builds + smoke-tested) + `sidecar_demo.json` manifest + `ModuleDetail.mode`/badge. (`22cafbd`)
  7. **G — Mobile app (honest scope).** ✅ Responsive mobile bottom tab bar (<md) + `pb` content padding; installable PWA (`public/manifest.webmanifest` + `sw.js` + `icon.png` + theme-color + SW registration in `main.tsx`). Native `tauri android`/`ios` build path documented as the boundary (SDKs absent here). (this chunk)
  8. **H — Block editor.** ✅ Block _persistence_ layer built (user-owned `BlockEditor.tsx` left untouched): `blocks` table (0002_blocks.sql migration), `block_save`/`block_list` IPC (data:write/data:read), `BlockRecord` type + bindings + browserMock, and a separate `Blocks.tsx` route (list + save). His editor can call the same IPC to persist composition. (this chunk)
- **Reference discipline:** Simple-Signage/smeMaster are READ-ONLY (patterns only). No porting.
- **Status:** A–H shipped + verified on `dev`. Loop complete.

## 53. Docs-to-code governance audit + remediation (2026-07-15)

- **Directive (user):** "work on all tasks all tiers, work with agent orchestration subagent each specific tasks todo checklist meanwhile commit in chunks and push dont forget to update docs." Interpreted as: run a full **docs-to-code governance audit** on the Master monolith (Tauri v2 + Rust + React 19 + Tailwind 4), fix all drift across every tier via parallel subagents + one orchestrator-owned code fix, commit in verified chunks, push `origin/dev`, and keep docs updated.

- **Decision — audit shape (two tiers).** Tier 1 = trust-repair (docs claiming things the code does/doesn't do); Tier 2 = hygiene (broken links, stale counts, mislabeled conventions, misplaced SUPERSEDED docs). The audit produced **12 findings (D1–D12) + G1 + DEP1 + K1–K4 + 2 gaps**. Highlights: README asserted `module_update_manifest` / `config_set_module` / `catalog_fetch` were "NOT done" when they already ship (§47/§52-A/C/E); SetupWizard path was wrong (`src/components/SetupWizard.tsx` → `src/components/modules/SetupWizard.tsx`); PLAN had 6 broken links + a `modular-comparison` link pointing at a moved file; NAMING-CONVENTION used a stale `LicenseTier` enum and omitted 5 real capabilities; ARCHITECTURE/ROADMAP under-counted modules (62) and Rust tests (28); `docs/platform/*` convergence/compatibility docs were SUPERSEDED by §51 but never moved/stamped; no single canonical event registry existed for the 62 manifests' declared events; no naming CI gate existed.

- **Decision — parallel execution (10 subagents).** 7 `docs-curator` + 3 `general` agents ran concurrently over **disjoint doc files** (per AGENTS §3 single-owner map — `DECISIONS.md`/`PLAN.md`/`INDEX.md` stayed orchestrator-owned). Each returned a short summary; the orchestrator re-ran the full gate on the merged tree (AGENTS §2 — leaf self-reports not trusted). Concrete doc fixes:
  - `docs/README.md`: removed false "NOT done" items; fixed SetupWizard path; counts 62 / 69 / 28.
  - `docs/PLAN.md`: fixed 6 broken links + `modular-comparison` link → `docs/reference/`; added SUPERSEDED note for `platform/*`.
  - `docs/NAMING-CONVENTION.md`: `LicenseTier` → `free|basic|pro|enterprise`; added 5 capabilities; closed NC-1; NC-3/§13 marked in-progress.
  - `docs/ARCHITECTURE.md`: §2 + §4 added automation/licensing/rbac/models/catalog; count 62.
  - `docs/AGENTS.md`: SetupWizard path + hooks/stores single-owner map updated.
  - `docs/ROADMAP.md`: Rust counts → 28 (14 integration + 14 SDK).
  - `docs/platform/convergence.md` + `compatibility.md` → moved to `docs/reference/` and stamped SUPERSEDED/DROPPED §51; `docs/INDEX.md` reconciled.

- **Decision — orchestrator-owned code fix (D10 / §20 #1).** The one code change touched shared Rust state, so it was **not** delegated: `manifests_dir` is now **resource-aware** in release builds (`app.path().resource_dir()`) with a CWD-probe fallback in dev. `src-tauri/src/lib.rs` resolves it once at boot and stores it in `AppState.manifests_dir` (`app_state.rs`); `catalog.rs` (`install_manifest`) and `ipc/mod.rs` (`module_rescan`) now read `state.manifests_dir`. (Tauri v2 `#[tauri::command]` mis-handles an injector `app: tauri::AppHandle` param — avoided by storing the resolved dir in state instead.)

- **Decision — additive governance tooling.** `src/lib/events.ts`: `MasterEventMap` (125 distinct events, conflict → `"both"`), `isKnownEvent`, `MasterEventNames` — the single canonical event registry (NC-3). `scripts/check_naming.mjs`: npm-style naming CI (snake_case manifest ids + capabilities; best-effort `internal.ts` drift) — runs green, 0 hard failures. `src-tauri/tauri.conf.json` bundles `../module-manifests` as a resource so the release path resolves.

- **Verification — full gate on merged tree (orchestrator-confirmmed):** `tsc --noEmit` 0; `vitest` **69/69** (19 files); `vite build` ok; `cargo test --workspace` **28** (14 integration + 14 SDK). Committed in 3 verified chunks (docs remediation → Rust `manifests_dir` fix → governance tooling) and pushed to `origin/dev`.

- **Status:** audit remediated; all tiers green; docs updated. Follow-up (not done this pass): promote `scripts/check_naming.mjs` into CI (EX governance), wire `MasterEventMap` assertions into a test, spread the event registry into module runtime.

## 54. Validated module forms + module configurability in Settings (2026-07-15)

- **Directive (user):** "improve some of the ui and validation of forms in modules and make module configurable in settings … modal in contact has a weird forms no validation … this kind of crud or db should be improved, either required null or based on column in table, error validation inside input and error validation when creating, always try catch, all modules nearly same."

- **Decision — one shared validation engine, not N bespoke forms.** The module pages (Contacts/Tasks/Displays/Playlists/Invoices) were custom in-memory forms that bypassed the existing DB-backed `ModelForm`/`ModelTable` and had **no validation** (silent `if (!x) return`), no try/catch, no inline errors. Built a single schema-driven layer so every record form validates identically:
  - `src/components/data/validation.ts`: `validateFieldValue` / `validateAll` / `coerceValue` + `modelFieldToSchema`. Validation is derived from a `FieldSchema` that mirrors a column — `nullable:false` ⇒ required, `type` ⇒ format (number/email/boolean), plus optional `min`/`max`/`minLength`/`maxLength`/`pattern`.
  - `src/components/data/ValidatedField.tsx`: input primitive with **inline error** (red border + message under the field).
  - `src/components/data/ValidatedForm.tsx`: schema-driven form; inline per-field errors **and** a top banner on submit; submit wrapped in **try/catch** (throws surface as the banner); `isPending` disables submit.
  - `src/components/data/ModuleRecordForm.tsx`: Modal wrapper so every module shares one add/edit surface.
  - **Enhanced `ModelForm.tsx`** (DB CRUD) to use the same engine + inline errors — DB and module forms now validate consistently.

- **Decision — applied to all module pages (parallel leaf agents, disjoint files).** Contacts rewritten by the orchestrator as the reference; Tasks/Displays/Playlists/Invoices converted by 4 parallel agents mirroring Contacts: each defines a `<X>_FIELDS: FieldSchema[]` schema and swaps its custom `<Modal>` form for `<ModuleRecordForm>`, with `handleSubmit` doing the in-memory update inside try/catch + `notify.success/error`. Settings gained a **ModulesPanel** (`useModules` + `ipc.configGetModule/SetModule`) rendering each module's `config_fields` as a validated form + Start/Stop — modules are now configurable from Settings.

- **Known limitation (flagged, not fixed this pass):** `FieldSchema` is flat, so the Invoices nested `LineItem[]` editor was dropped from the create form (list/totals/remove preserved). Nested sub-forms need a custom field type — candidate for the CRUD-manager phase.

- **Verification — full gate on merged tree (orchestrator-confirmed):** `tsc --noEmit` 0; `vitest` **69/69**; `vite build` ok. Committed in 3 verified chunks (foundation → module pages → settings) and pushed to `origin/dev`.

- **Status:** Phase 1 done. Next: Phase 2 module manager (builder/updater) + Phase 3 CRUD manager (builder/updater).

## 55. Module manager + CRUD manager builder/updater (2026-07-15)

- **Directive (user):** "… then jump on module manager (builder/updater) and crud manager (builder/updater)." After Phase 1 (validated forms + module config in Settings), make the two manager surfaces actual builders/updaters rather than read/row-only UIs.

- **Decision — module manager builder/updater (`src/routes/Modules.tsx`).** Added a **New module** action + `ModuleBuilderModal` (schema-driven `ValidatedForm` in a `Modal`): fields `id` (required, snake_case pattern), `name` (required), `description` (textarea), `classification` (select), `capabilities` (comma-separated). On submit it builds a `ModuleManifest` (`{ id, name, description?, manifest_version:1, version:"0.1.0", classification, capabilities: string[] }`) and calls `ipc.moduleUpdateManifest(id, json)` inside try/catch + `notify`. Edit mode prefills from `ipc.moduleManifest(id)` and fixes the id. `ModuleCard` gained an optional `onEdit` prop (pencil button) wired to open the modal in edit mode. This closes the "backend stubbed" gap noted at the old line 480 — modules can now be created/updated from the UI.

- **Decision — CRUD manager builder/updater (`src/routes/CrudBuilder.tsx`).** Previously only edited _rows_; now also manages _table structure_. Added: **New Table** modal (name + dynamic column rows with type/nullable/pk/unique, snake_case + at-least-one-pk validation) → `useCreateTable().mutateAsync`; a **Table structure** panel for the selected table with per-column **Drop** (`ipc.dbDropColumn` + `info.refetch()`) and an inline **Add column** form (`ipc.dbAddColumn`); and a **Drop table** danger action (`useDropTable()` + `tables.refetch()` + clear selection). All existing row CRUD (filters, ordering, inline edit, bulk delete, ⌘K switcher) preserved.

- **Verification — full gate on merged tree (orchestrator-confirmed):** `tsc --noEmit` 0; `vitest` **69/69**; `vite build` ok. Committed in 2 verified chunks (module manager → CRUD manager) + this DECISIONS entry, pushed to `origin/dev`.

- **Status:** Phase 1–3 done. Modules + CRUD are now real builders/updaters. Follow-ups (not done): nested sub-forms (Invoices `LineItem[]`), manifest validation against the SDK `ModuleManifest` schema on save, and spreading the schema-driven `ValidatedForm` into the module builder's `config_fields` editor.

## §56 — Laravel-inspired core: event bus, models, artisan generator (2026-07-15)

**Trigger:** User wanted to "get inspired by Laravel" (api broadcasting, events, commands, models/database, easy `make:*` generation) to improve Master's core — explicitly NOT to copy Laravel's architecture.

**What shipped (all gate-green: tsc 0, vitest 82/82, vite build ok):**

1. **Typed event bus — `src/lib/bus.ts`** (broadcasting/events). `on(event, handler)` / `once` / `off` / `emit(event, payload)`. Strict: emitting or subscribing to an event not declared in `MasterEventMap` (`src/lib/events.ts`) throws, so the event catalogue stays the single source of truth. Framework-agnostic (no React) -> unit-tested in Node (`src/lib/bus.test.ts`).

2. **`defineModel` — `src/lib/model.ts`** (models/database). Binds a table name to a `FieldSchema[]` (the SAME schema the form engine uses) and returns validated CRUD (`ensureTable`, `create`, `update`, `remove`, `list`, `find`) over the existing dynamic DB layer (`ipc.db*`). Reuses `validateAll`/`coerceValue` from the form engine, so a model's rules == its form's rules. `create` validates all fields; `update` is a true partial update (only provided fields validated/coerced — a bug caught by tests where a full coerce was clobbering absent columns with `null`). Optional model events: when `${table}:created|updated|deleted` is registered in `MasterEventMap`, the model broadcasts it via the bus after each write. Tested with a mocked `ipc` (`src/lib/model.test.ts`).

3. **Artisan-like generator — `scripts/master-make.mjs`** (commands). `npm run make <command> [args]`:
   - `make:module <Name>` -> `modules/<kebab>/manifest.json` skeleton
   - `make:model <Name> [f:type...]` -> `src/lib/models/<Name>.ts` (`defineModel` scaffold)
   - `make:event <domain:action>` -> registers the event in `src/lib/events.ts`
   - `make:table <module> <table>` -> appends a table to a module manifest
     Pure Node, no deps. Added `"make": "node scripts/master-make.mjs"` to package.json scripts.

**Decisions / rationale:**

- Did NOT replicate Laravel's Eloquent/ServiceProvider/artisan-PHP arch. Reused Master's existing primitives (form `FieldSchema`, dynamic `ipc.db*`, static `MasterEventMap`) and extended them — one schema drives forms + models + validation.
- Bus is strict-by-default (unknown events throw) to keep the event map authoritative, mirroring Laravel's explicit event registration.
- Generator is a Node CLI (not PHP) because Master's frontend is TS; it scaffolds real, compilable TS/JSON.

**Also completed (flagged follow-ups from prior phases):**

- Invoices `LineItem[]` nested sub-form restored via the new `repeatable` field type (`src/components/data/validation.ts` + `ValidatedField.tsx` `RepeatableField`).
- Module builder now validates the constructed manifest against `moduleManifestSchema` (`src/lib/manifest.ts`) before `ipc.moduleUpdateManifest`, and exposes a `config_fields` repeatable editor.

**Follow-ups (not done):** wire `bus.emit` into existing record forms (e.g. emit `invoice:created` after save) once those events are registered; add a `useBus` React hook for component subscriptions; spread `defineModel` into the module/CRUD managers to replace ad-hoc `ipc.db*` calls.
**Expansion round (same session, §56 continued):**

- `src/lib/useBus.ts` — `useBusEvent(event, handler)` (subscribes for component lifetime, always calls latest handler via ref) + `useBus()` API hook. Tested (`src/lib/useBus.test.tsx`).
- Real broadcasting wired: registered `notes:created|updated|deleted` in `MasterEventMap` and `emit(...)` from `src/routes/Notes.tsx` after each DB op — proves the bus fires on real actions.
- Generator gained `make:page <Name>` and `make:component <Name>` (scaffold `src/routes/<Name>.tsx` / `src/components/ui/<Name>.tsx` following repo conventions).
- `src/lib/useModel.ts` — `useModel(table, fields)` React hook: reactive `rows`/`loading`/`error` + `create`/`update`/`remove` that re-fetch after mutation (Eloquent-meets-ReactQuery, adapted). Tested (`src/lib/useModel.test.tsx`).
- Gate after expansion: tsc 0; vitest **90/90** (23 files); vite build ok. Committed in 3 chunks + pushed to `origin/dev`.

## §57 — Reset / start-fresh, richer settings + theming, stabilized modules & catalog (2026-07-15)

**Trigger:** User: "is the core enough? are docs all updated/reflecting the project? settings and theming should have more + reset DB to start fresh. make sure modules/catalog work — they're still not fixed/improved/stabilized." So: deepen settings/theming, add a factory reset, and fix the still-broken modules/catalog flows.

**What shipped (gate-green: tsc 0; vitest 90/90; vite build ok; `cargo check` ok):**

1. **Factory reset (Rust + IPC + UI).**
   - `src-tauri/src/db/dynamic.rs` — `drop_all_tables(conn)`: drops every user table (skips `sqlite_*` + the `system_*` tables: `users`, `roles`, `actors`, `actor_roles`, `sessions`, `capabilities`, `module_config`, `app_config`, `audit_log`, `migrations`) so the app boots clean but stays operable.
   - `src-tauri/src/config/mod.rs` — `ConfigService::reset()`: restores `app_config` defaults + `DELETE FROM module_config`.
   - `src-tauri/src/ipc/mod.rs` — new `db_reset` (returns dropped count) + `config_reset` commands; registered in `lib.rs` invoke handler.
   - `src/bindings/internal.ts` — `dbReset()`, `configReset()`.

2. **Richer settings + theming.**
   - `src/components/theme/ThemeProvider.tsx` — added `resetTheme()` (reverts to defaults, clears persisted value).
   - `src/routes/Settings.tsx` — new **Danger zone** card: "Reset theme to default" (calls `resetTheme`) + "Reset everything (start fresh)" (calls `dbReset` + `configReset` + `resetTheme`, then invalidates all React-Query caches) behind a `ConfirmDialog`.
   - `src/components/settings/AppConfigPanel.tsx` — module `config_fields` are now **editable + persisted** (the N3 value-persist follow-up). Each field renders as a real input (string/number/secret/boolean/select→text) and saves via `config_set_module`; saved values load from `config_get_module` and survive a factory reset (they live in the `module_config` system table).

3. **Stabilized modules & catalog (the still-broken flows).**
   - `src-tauri/src/catalog.rs` — `catalog_list` / `catalog_install` now read the catalog dir from `AppState.catalog_dir` instead of a CWD-relative `catalog_dir_probe()`. `lib.rs` computes `catalog_dir` resource-aware (bundled via `tauri.conf.json` `bundle.resources` in release, CWD-probe fallback in dev) — **fixes the release bug where the catalog was empty**. Removed the now-unused `catalog_dir_probe` from `catalog.rs`.
   - `src/routes/Modules.tsx` — `importFile` now **actually persists** the manifest via `ipc.moduleUpdateManifest(parsed.id, JSON.stringify(parsed))` (was a fake validate-and-show-success that never wrote the file). New modules created via `ModuleBuilderModal` now call `ipc.moduleEnsureActive(id)` so they're activated (best-effort). `installFromCatalog` now does real work — `catalogInstall` + `moduleEnsureActive` + refetch — instead of a fake `runInstallFlow` progress animation.

**Decisions / rationale:**

- Reset is deliberately scoped to _user_ data: system tables (auth, config, capabilities, module_config, audit) survive so the app remains usable after a reset (no re-seed/login dead-end). This matches "start fresh" without bricking the install.
- Catalog path fix mirrors the already-correct `manifests_dir` resolution (resource-dir-first, CWD-fallback) so release builds behave like dev.
- The `runInstallFlow` fake-progress helper is retained only for lifecycle start/stop/restart (real IPC work happens around it); install/import now show progress tied to real awaits.

**Verification:** tsc 0; vitest 90/90 (23 files); vite build ok; `cargo check` ok (1 pre-existing unrelated `pid` warning in `ipc/mod.rs:875`). Not yet committed — pending orchestrator commit + push to `origin/dev`.

**Docs note:** surface docs (README, ARCHITECTURE, DEVELOPER-GUIDE, ROADMAP, PLAN, MASTER-CORE, NAMING-CONVENTION, AGENTS) already reflect §54–§56 and current counts (90 tests / 62 manifests); the earlier drift audit over-reported. This §57 records the reset/settings/catalog work.

## §58 — RBAC capability gating on ALL IPC commands (2026-07-25)

Recorded post-hoc: commit `732b733` enforced capability gating on every IPC
command (see commit message; this entry reserves the §58 number it cited).

## §59 — Plugin platform evolution, Gates 1–5 (2026-07-26)

**Decision:** evolve the module system into a plugin platform per
[`docs/specs/11-plugin-architecture-evolution.md`](./specs/11-plugin-architecture-evolution.md),
adopting the SignSync plugin-extensibility *patterns* only (no code ported — §51 stands).
All five gates landed additively; nothing broke.

- **Gate 1 — SDK lifecycle parity:** `HealthStatus` + default-impl'd
  `init`/`health_check`/`is_critical` on the `Module` trait
  (`crates/modules/src/{lib,module}.rs`); registry calls `init` before `start`,
  `ModuleRegistry::health()`; new `module_health` IPC + typed binding/mock.
- **Gate 2 — Sidecar protocol v1:** `SIDECAR_PROTOCOL_VERSION = 1`,
  `ModuleRequest::Ping` / `ModuleResponse::Pong{protocol_version}`,
  `SidecarTransport::{ping,is_alive}`; absent `Pong` = legacy v0. Wire format
  documented in `docs/modules/module-system.md`; `crates/sidecar-example` is
  the copy-template and answers Ping.
- **Gate 3 — Plugin-crate convention:** pilot `crates/plugin-notes`
  (depends only on `master-modules`), workspace member, optional dep +
  default-on `plugin-notes` feature in `src-tauri/Cargo.toml`, cfg-gated
  registration in `src-tauri/src/modules/mod.rs`. Scaffolding recipe:
  `docs/DEVELOPER-GUIDE.md §10`. Compiles feature-on AND feature-off.
- **Gate 4 — Additive manifest fields:** optional `architecture`
  (`PluginArchitecture`, defaults from `mode`), `events_io{emits,consumes}`,
  `protocol_version` in serde (`crates/modules/src/lib.rs`) + zod
  (`src/lib/manifest.ts`); surfaced on `ModuleInfo`; backfilled
  `sidecar_demo.json` + `notes.json`; `MANIFEST_VERSION` stays 1.
  Contract doc: `docs/modules/module-contract.md`.
- **Gate 5 — Signed catalog install:** `verify_catalog_manifest` in
  `src-tauri/src/catalog.rs` gates `install_manifest` (all three install
  paths): valid signature → install; unsigned/invalid → `AppError::Forbidden`
  ("unsigned manifest rejected") surfaced as toast; dev-mode exception with
  tracing warning. `catalog/notes.json` dev-signed;
  `crates/modules/examples/sign_manifest_dev.rs` helper;
  `docs/modules/module-signing.md §9`.

**Verification (fresh, 2026-07-26):** `cargo check --workspace` 0 errors;
`cargo test -p master --lib` 4/4; `cargo test -p master-modules` 20/20;
`cargo test -p plugin-notes` 2/2; `npx tsc --noEmit` 0 errors;
`npm run build` ok; `npx vitest run` 87 passed / 3 failed — the 3 failures are
the pre-existing, unrelated `ThemeProvider.test.tsx` `localStorage.clear`
breakage (red before this work started).

**Environment notes:** host default_host_triple had flipped to `-gnu`
(no `windres` → tauri-winres build failure); fixed via
`rustup set default-host x86_64-pc-windows-msvc`. Disk hit 100% mid-run;
freed by deleting `target/debug/incremental`; long tests run with
`CARGO_INCREMENTAL=0` when space is tight.

Not committed — pending orchestrator commit.

## §60 — Manifest consolidation across signage + sme dialects (Loop 2, 2026-07-26)

**Decision:** consolidate the module-manifest corpus using Simple-Signage and
smeMaster manifests as READ-ONLY data-shape references (§51 — no porting;
manifests rewritten in Master convention). Worksheet + audit trail:
[`docs/modules/manifest-consolidation.md`](./modules/manifest-consolidation.md).

- **Schema superset:** promoted `feature_flags[]` + `tool_types[]` (present in
  Master's own JSONs but silently dropped by serde/zod — real data-loss bug)
  and added new `suites[]` (e.g. `["signage","sme"]`, aligns with
  `AppConfig.active_suite`) as optional additive fields in
  `crates/modules/src/lib.rs` + `src/lib/manifest.ts`; surfaced on `ModuleInfo`.
- **Guard test:** `all_repo_manifests_parse` (crates/modules) parses every
  `module-manifests/*.json`; fails naming the offending file.
- **Corpus:** 62 → **69** manifests. Added: `ai_gateway`, `ai_local`,
  `ai_sidecar` (sidecar mode, protocol v1), `media_probe`, `scanner`,
  `thumbnail_cache`, `content`. Enriched: `events`, `imap` (sme merge).
  Unified: `error` → existing `errors` (dup, ratio 0.91). Skipped dups/noise:
  `channels`, `sync`, `utility`, etc. All manifests (except foreign-WIP
  `ai.json`) now carry `suites`.

**Verification (fresh):** `cargo test -p master-modules` 23/23 (incl.
validate-all); registry tests 5/5; `tsc --noEmit` 0 errors; `vitest run`
90 passed / 3 failed (pre-existing ThemeProvider.test.tsx only).

**Env note:** `npx` shim broke mid-session (Bash/ERROR_SERVICE_DOES_NOT_EXIST);
workaround: `node node_modules/typescript/bin/tsc` / `node node_modules/vitest/vitest.mjs run`.

Not committed — pending orchestrator commit.

## §61 — Suite-aware module filtering + vitest localStorage polyfill (2026-07-26)

- **Suite filter:** `/modules` (installed view) now shows suite filter pills
  ("All suites" + each suite declared across manifests). Default follows
  `AppConfig.active_suite` when that suite exists in the corpus; otherwise
  "All". Untagged modules (no `suites`) are treated as universal and always
  shown. Implemented in `src/routes/Modules.tsx` via `useConfig()` + the
  `suites[]` field from §60; browser mock (`src/bindings/internal.ts`) seeds
  signage-only / sme-only / both examples so the filter is explorable.
- **Test fix:** `src/test/setup.ts` polyfills a spec-compliant in-memory
  `localStorage`/`sessionStorage` when Node's experimental global Storage is
  present-but-dead (Node ≥22 without `--localstorage-file`). This shadowed
  jsdom and broke `ThemeProvider.test.tsx` (`localStorage.clear is not a
  function`). Suite now 96/96 green.
