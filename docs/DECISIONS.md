# Decisions & Deviations

This file records the architecture decisions for Master, especially where they **override**
the earlier `foundation-skeleton-plan.md` (sub-project #1) and `modularized.md`.

---

## 1. Stack (OVERRIDES old plan)

| Aspect | Old plan (`foundation-skeleton-plan.md`) | **Master decision** | Why |
|--------|------------------------------------------|---------------------|-----|
| React | 18 | **19** | matches Simple-Signage + smeMaster (portability) |
| UI lib | Mantine v7 | **none (raw Tailwind 4)** | Mantine components don't transfer to siblings; raw Tailwind does |
| Router | TanStack Router v1 | **react-router-dom v7** | Simple-Signage uses it; simpler; smeMaster needs a light wrapper only |
| Tailwind | v3 (implied) | **v4** | matches siblings |
| IPC types | tauri-specta codegen | **hand-maintained `bindings/internal.ts`** | full control, deterministic build, no generator lock-in |
| DB | rusqlite + r2d2 (WAL) | **same** | unchanged — compatible |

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
