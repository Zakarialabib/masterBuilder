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
  registry with zero code changes. 65+ module declarations already present.
- **Dynamic DB studio** (`/database`): model tables/columns, preview `CREATE TABLE` SQL.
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
