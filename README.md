# masterBuilder

A portable **Tauri v2 + Rust + React 19 + Tailwind 4** application core for building modular business apps. It is the shared foundation that Simple-Signage, smeMaster, and future projects (CRM, digital signage, etc.) reuse without rewriting the plumbing: database, auth, logging, typed IPC, a module system, a dynamic database studio, and a drag-and-drop block editor.

**Status:** Active development. The core platform and manifest-driven module runtime are implemented, with 73 module manifests and a passing frontend/Rust test suite. This is not a production deployment; validate against your hardware and workload before relying on it.

## Why it exists

Most app stacks start by rebuilding the same plumbing: SQLite schema/migrations, auth/sessions, config, logging, IPC, module lifecycle, and a CRUD UI. masterBuilder provides that foundation once, then lets business apps compose modules from JSON manifests.

## Quick start

### Prerequisites

- Node.js 20+
- Rust 1.78+ (stable)
- npm 10+
- Tauri OS dependencies (Linux: webkit2gtk-4.1, libxdo, libssl, and related libs; see `.github/workflows/ci.yml`)

### 1. Install

```bash
git clone https://github.com/Zakarialabib/masterBuilder.git
cd masterBuilder
npm install
```

### 2. Run

Frontend only (browser, mock IPC):

```bash
npm run dev          # http://localhost:1420
```

Full desktop app (Rust + webview):

```bash
npm run tauri        # runs `tauri dev`
```

### 3. Verify

```bash
npm run typecheck    # tsc --noEmit
npm test             # vitest
npm run build        # vite build
cd src-tauri && cargo check
cd src-tauri && cargo test
```

## What's included

- **Core essentials** (predefault): errors, logging (ring buffer), SQLite pool + migrations,
  config/feature-flags, local auth (argon2id, OAuth-ready trait), server-side `proxy_content`
  (ETag cache, CORS-free), in-process queue, multi-window manager.
- **Module system**: drop a JSON manifest in `module-manifests/` → it shows up in the UI and
  registry with zero code changes. 70+ module declarations already present.
- **Local catalog + marketplace** (`/catalog`): browse the local `catalog/` registry and install
  modules at runtime; the Modules page also surfaces an Installed | Catalog tab.
- **RBAC** (`/roles`): roles = named sets of entitlements, actor→role assignment, `rbac_check`.
  **Enforced** at the module-lifecycle boundary — `module_start`/`module_stop`/`module_restart`
  consult RBAC and deny unentitled actors (`AppError::Forbidden`); the seeded admin is superuser.
- **Dynamic DB studio** (`/database`): create/alter tables and run real DDL/DML over a typed,
  injection-safe path; import `.sql` / `.db` / `.json`.
- **Crud / Model builders**: auto-CRUD UI (`/crud`) from any table; dynamic `ModelDef` → table +
  form + API (`/models`); every table editable in `CrudBuilder`.
- **Module discoverability** (`/modules/:id`): any manifest's tables/events/config/caps surface as
  a page, each table deep-linking into `CrudBuilder`. The **Config** tab renders the manifest's
  `config_fields` as editable, persisted controls (per-module key/value store).
- **Dependency-ordered boot**: `start_active()` brings up `always_active` / previously-`Active`
  modules in topological order, pulling in required dependencies first so a suite boots bottom-up
  (e.g. `db` before anything that builds on it); dependency cycles are broken safely.
- **Automation** (`/automation`): event-bus rules + webhooks driven by module-declared events.
- **Block editor** (`/blocks`): dnd-kit drag-and-drop page builder with ready templates,
  JSON-serialized (the portable page model).
- **App suite selection**: `config.active_suite` switches the business context
  (signage | crm | ...).

## Security / production readiness

Read this before exposing the app to untrusted or multi-tenant users:

- RBAC currently gates module lifecycle; `db_query`, catalog install, and some other IPC are open.
- Manifest signing is opt-in by default so legacy unsigned manifests keep loading.
- There is no per-tenant isolation or real user directory/workspaces yet.
- Remote-catalog versioning/update/rollback and the plugin-platform gates are still in progress.

See `docs/ROADMAP.md` and `docs/DECISIONS.md` for the current frontier.

## Repository layout

```text
masterBuilder/
├── src/                     # React 19 + TypeScript frontend
│   ├── routes/              # one file per page
│   ├── components/          # ui primitives, shell, data, modules, theme
│   ├── hooks/               # TanStack Query hooks for IPC
│   ├── stores/              # Zustand stores
│   └── bindings/internal.ts # hand-maintained IPC contract + browser mocks
├── src-tauri/               # Tauri v2 Rust host
│   └── src/
│       ├── ipc/             # #[tauri::command] functions
│       ├── db/              # SQLite, dynamic DDL, migrations
│       ├── auth/            # auth provider + sessions
│       ├── modules/         # registry, lifecycle, capability gate
│       └── automation/      # event bus, rules, webhooks
├── crates/modules/          # Tauri-free reusable module SDK
├── module-manifests/        # 73 JSON module manifests
├── catalog/                 # local catalog/marketplace data
├── docs/                    # architecture, guides, specs, decisions
└── LICENSE                  # Apache-2.0
```

## Documentation

- [`docs/README.md`](./docs/README.md) — full project guide, status, and project layout
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — three-layer architecture and boot sequence
- [`docs/DEVELOPER-GUIDE.md`](./docs/DEVELOPER-GUIDE.md) — build/extend guide, IPC contract, gotchas
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — what's done, what's next, test counts
- [`docs/CONTRIBUTING.md`](./docs/CONTRIBUTING.md) — contribution and verification gate
- [`docs/AGENTS.md`](./docs/AGENTS.md) — multi-agent orchestration guide for AI coding agents

## Testing

Current suite (see `docs/ROADMAP.md` for the living ledger):

- **Frontend:** 90 tests / 23 files (Vitest)
- **Rust:** 28 tests (14 integration + 14 SDK)
- **Type check:** `tsc --noEmit` with 0 errors

Run `npm run typecheck`, `npm test`, `npm run build`, and `cd src-tauri && cargo test` after
changes. CI runs the frontend gate and the portable SDK tests on PRs.

## Notes

- IPC types are hand-maintained in `src/bindings/internal.ts` (with a browser mock fallback),
  not generated — see `docs/DEVELOPER-GUIDE.md §IPC`.
- `camcontrol` is SolidJS and out of scope unless converted to React.
- Simple-Signage and smeMaster are read-only reference projects; no code is ported into
  masterBuilder. See `docs/DECISIONS.md` §51.

## Contributing

Contributions are welcome. Ship changes on `dev`, run the verification gate above, and open a
pull request with a clear summary and test notes. See `docs/CONTRIBUTING.md`.

## License

Apache-2.0. See [`LICENSE`](./LICENSE).

Copyright (c) 2026 Zakaria Labib.