# Master

A portable **Tauri v2 + Rust + React 19 + Tailwind 4** application core. It is the shared
foundation that Simple-Signage, smeMaster, and future projects (CRM, digital signage, etc.)
reuse without rewriting the plumbing: database, auth, logging, typed IPC, a module system, a
dynamic database studio, and a drag-and-drop block editor.

## Quick start

```bash
npm install
npm run dev            # frontend only (browser, mock IPC)
# or full desktop app:
npm run tauri dev      # == cargo tauri dev (in src-tauri)
```

Verify:
```bash
cargo check            # Rust compiles
npx tsc --noEmit       # frontend types OK
npx vite build         # production bundle -> dist/
```

## What's included

- **Core essentials** (predefault): errors, logging (ring buffer), SQLite pool + migrations,
  config/feature-flags, local auth (argon2id, OAuth-ready trait), server-side `proxy_content`
  (ETag cache, CORS-free), in-process queue, multi-window manager.
- **Module system**: drop a JSON manifest in `module-manifests/` → it shows up in the UI and
  registry with zero code changes. 60+ module declarations already present.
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

## Docs

See [`docs/`](./docs/) — start with [`docs/DEVELOPER-GUIDE.md`](./docs/DEVELOPER-GUIDE.md)
(if you're an AI agent extending this) and [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## Notes

- IPC types are hand-maintained in `src/bindings/internal.ts` (with a browser mock fallback),
  not generated — see `docs/DEVELOPER-GUIDE.md §IPC`.
- `camcontrol` is SolidJS and out of scope unless converted to React.
