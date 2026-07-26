# Master — Architecture Overview

`Master` is a **modular application core** built with Tauri v2 (Rust) + React 19 + Tailwind 4.
Its purpose is to be a self-contained foundation that Master's own modules build on, reusing
one plumbing layer (DB, auth, logging, IPC, modules, dynamic schema, block editor) across
every feature instead of forking per app.

This document is the human + AI-agent entry point. Read it before touching code.

---

## 1. Design Principles

1. **Single source of truth per concern.** One crate/module owns each cross-cutting concern.
2. **Move code, not rewrite it.** Features are expressed as modules so they transfer between
   transport modes (embedded / sidecar / standalone) with minimal changes. See `COMPATIBILITY.md`.
3. **Typed IPC contract is hand-maintained** (`src/bindings/internal.ts`) rather than generated,
   so we keep full control and the skeleton compiles without a codegen step. (See `DEVELOPER-GUIDE.md §IPC`.)
4. **Modules are discovered, not hardcoded.** Drop a JSON manifest into `module-manifests/`
   and it appears in the UI + registry with zero code changes.
5. **Fail soft.** Frontend runs in a plain browser (no Tauri) via mock IPC so the UI is always explorable.

## 2. Workspace Layout

```
master/
├── Cargo.toml                 # workspace: members [src-tauri, crates/modules]
├── crates/
│   └── modules/               # master-modules: shared module SDK (no Tauri deps)
│       └── src/lib.rs         # ModuleManifest, ModuleStatus, ModuleClassification, traits
├── src-tauri/                 # Rust binary (the "core")
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── build.rs
│   ├── icons/
│   └── src/
│       ├── main.rs            # entry: calls master_core::run()
│       ├── lib.rs             # run(): panic hook, tracing, db, config, auth, modules, serve
│       ├── error.rs           # AppError (thiserror) — mirrors errors.json variants
│       ├── app_state.rs       # AppState (Tauri-managed)
│       ├── logging.rs         # in-memory ring buffer + tracing layer
│       ├── automation/        # AutomationEngine (workflow/trigger execution)
│       ├── licensing/         # EntitlementEngine (license + entitlements)
│       ├── rbac/              # roles + entitlements (rbac_check)
│       ├── models/            # ModelRegistry (canonical data models)
│       ├── catalog.rs         # local catalog + marketplace (catalog_fetch)
│       ├── migrations/        # SQL migrations (top-level runner set)
│       ├── db/                # pool (r2d2+rusqlite, WAL), migration runner, KV, migrations/*.sql
│       ├── config/            # AppConfig service (KV-backed)
│       ├── auth/             # LocalProvider (argon2id) + AuthProvider trait (OAuth-ready)
│       ├── network/           # proxy_content: server-side fetch w/ ETag cache (CORS-free)
│       ├── queue/             # in-process job queue (module workers)
│   ├── modules/               # ModuleRegistry (scans manifests, real lifecycle + capability gate)
│       ├── windows/           # multi-window manager (falls back on Android)
│       └── ipc/mod.rs         # ALL #[tauri::command]s (return Result<T, AppError>)
├── src/                       # React 19 frontend
│   ├── bindings/internal.ts   # hand-maintained typed IPC (mock fallback in browser)
│   ├── main.tsx, App.tsx
│   ├── styles/globals.css     # Tailwind 4 entry
│   ├── lib/                   # db.ts (schema model), i18n.ts, log.ts, bus.ts (typed event bus), model.ts (defineModel CRUD), useModel.ts / useBus.ts (React bindings), manifest.ts (zod manifest schema)
│   ├── stores/                # zustand: session, ui
│   ├── hooks/                 # useHealth, useModules, useAuth, useLogs, useConfig
│   ├── components/shell/      # AppShell, CommandPalette
│   └── routes/                # Dashboard, Login, Modules, ModulePage, CrudBuilder, Catalog, Theming, Config, Contacts, Tasks, Displays, Playlists, Invoices, Notes, DatabaseStudio, BlockEditor, Logs, Settings
├── module-manifests/          # 69 module manifests (catalog, see MODULE-CONTRACT.md)
├── sdk/signage-source-sdk/    # reusable authoring SDK for signage channel sources
└── docs/                      # this folder
```

## 3. Boot Sequence (lib.rs::run)

```
panic hook ─▶ ring buffer + log
tracing_subscriber ─▶ EnvFilter + RingLayer
Tauri setup:
  ├─ open DB pool (WAL, busy_timeout) at app_data_dir/master.db
  ├─ run migrations (src/db/migrations/*.sql)
  ├─ ConfigService (KV)
  ├─ auth seed (default admin / admin123, force_pw_change)
  ├─ ModuleRegistry.scan(module-manifests/)
  ├─ NetworkService, QueueService, WindowManager, AuthState
  └─ manage(AppState) + invoke_handler(commands)
```

## 4. Core Concerns (the "predefault" essentials)

| Concern          | Rust                                                           | Frontend                                                                                           | Notes                                                                                                           |
| ---------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| errors           | `error.rs` `AppError`                                          | `bindings/internal.ts`                                                                             | variants mirror `errors.json` exactly                                                                           |
| logging          | `logging.rs` ring buffer + tracing                             | `/logs` page, `lib/log.ts`                                                                         | 1000-entry cap, bridged to frontend                                                                             |
| db               | `db/` pool + migrations + KV + **`dynamic.rs` (live DDL/DML)** | `lib/db.ts` schema model                                                                           | WAL; `db_create/select/insert/update/delete` wired to IPC                                                       |
| config           | `config/` AppConfig                                            | `useConfig`                                                                                        | feature flags mirror sibling FEATURE_FLAGS                                                                      |
| auth             | `auth/` LocalProvider + trait                                  | `useAuth`, `/login`                                                                                | argon2id; OAuth plugs in via trait                                                                              |
| network          | `network/` proxy_content                                       | `ipc.proxyContent`                                                                                 | server-side fetch, ETag cache, CORS-free                                                                        |
| queue            | `queue/` in-process                                            | `ipc.queue_*`                                                                                      | module job workers (future)                                                                                     |
| modules          | `modules/` registry                                            | `useModules`, `/modules`, `/modules/:id`                                                           | scans manifests; real start/stop lifecycle + `CapabilityGate`                                                   |
| windows          | `windows/` manager                                             | `ipc.window_*`                                                                                     | multi-window; Android falls back                                                                                |
| automation       | `automation/mod.rs` AutomationEngine                           | `src/routes/Automation.tsx`                                                                        | workflow/trigger execution                                                                                      |
| licensing        | `licensing/mod.rs` EntitlementEngine                           | `useLicense.ts`, `Paywall.tsx`                                                                     | license + entitlements gate                                                                                     |
| rbac             | `rbac/mod.rs`                                                  | `Roles.tsx`, `Users.tsx`                                                                           | roles + actor_roles + `rbac_check`                                                                              |
| models           | `models/mod.rs` ModelRegistry                                  | `ModelBuilder.tsx`                                                                                 | canonical data models                                                                                           |
| catalog          | `catalog.rs`                                                   | `Catalog.tsx`                                                                                      | local catalog + marketplace (`catalog_fetch`)                                                                   |
| forms/validation | —                                                              | `components/data/validation.ts`, `ValidatedForm.tsx`, `ValidatedField.tsx`, `ModuleRecordForm.tsx` | schema-driven `FieldSchema`; `repeatable` field type for nested sub-records (invoice line items, config_fields) |
| laravel-core     | — (Rust host owns DB/events)                                   | `lib/bus.ts`, `lib/model.ts`, `lib/useModel.ts`, `lib/useBus.ts`, `lib/manifest.ts`                | typed event bus + validated CRUD models over `ipc.db*`; `npm run make` artisan-like generator                   |
| system           | `ipc` ping/version/health                                      | Dashboard health cards                                                                             | —                                                                                                               |

## 5. App-Specific / Optional Layers (deferred, slots ready)

- **App suite** (signage | crm | ...): selected via `AppConfig.active_suite`; feature flags activate optional modules.
- **AI / RAG / Vault / Deliverability**: declared as optional module manifests; their Rust
  impls slot into `modules/` later following the same pattern as the stub.
- **Block editor**: already functional (`/blocks`) — drag-and-drop, ready templates, JSON-serialized.

## 6. Verification (current state)

- `cargo check` — passes (only dead-code warnings).
- `npx tsc --noEmit` — passes (0 errors).
- `npx vite build` — produces `dist/`.
- `tauri dev` — launches the desktop window (run from `src-tauri` via `cargo tauri dev` or `npm run tauri dev`).
- Browser-only mode — UI loads with mock IPC (no Rust) for fast iteration; DB/CRUD use mocked data.
- **Live module wired:** DatabaseStudio (`/database`) performs real DDL/DML via `db_*` IPC
  commands; every module install/choose/import/upload/demo and DB operation shows a progress
  bar + try-catch notification (`src/stores/notifications.ts` + `src/components/ui/Toaster.tsx`).

See `DEVELOPER-GUIDE.md` for the full command list and contribution rules, and `PLAN.md` for
the broader builders roadmap.
