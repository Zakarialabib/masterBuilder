# Master — Broad Plan (builders perspective)

This is the **rebuilt plan** inspired by the original specs (`modularized.md`, the
signage SDK, the monetization roadmap) and the work done so far. It widens the lens from
"a skeleton" to "a set of builders that ship portable app modules."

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
+ `src/components/ui/Toaster.tsx`). This is the UX contract for all module operations.

### Install / choose
- Modules page lists scanned manifests; "Choose" calls `module_ensure_active` (real backend
  stub) wrapped in a staged progress toast.
### Import / upload
- Drag/drop or pick a `.json` manifest → validated with zod → registered (UI) → rescan.
- The Rust side will copy it into `module-manifests/` + reload the registry (deferred).
### Demo
- "Load demo" ships a bundled sample manifest via the same progress flow.

## 3. Inspirations absorbed

- **signage-source-sdk** → the "author once, register many" pattern becomes the module pattern.
- **modularized.md** → `ModuleStatus` enum + manifest schema are implemented verbatim.
- **monetization roadmap** → entitlements expressed as optional `licensing` module + feature
  flags, not hardcoded paywalls (see `docs/MONETIZATION.md`).
- **Stremio/proxy** → `proxy_content` (ETag cache, CORS-free) reused for any feed.

## 4. Roadmap

| Phase | Deliverable | Status |
|-------|-------------|--------|
| A | Skeleton: Rust core + React 19 + Tailwind 4 + typed IPC | done |
| B | Core essentials: errors, logging, db pool, config, auth, network, queue, windows | done |
| C | Module system: manifest scan + registry + UI | done (stub lifecycle) |
| D | **DatabaseBuilder (live CRUD)** | done |
| E | PageBuilder / BlockEditor (drag-drop) | done |
| F | **CrudBuilder (auto UI from schema)** | done |
| G | **Real module lifecycle: start/stop/restart + persisted status (`module_status` table)** | done |
| H | Dynamic DDL polish + indexes/FKs in DatabaseBuilder | next |
| I | Entitlement engine (`licensing` module) + paywall UI | deferred |
| J | Asset pipeline for premium templates/blocks | deferred |

## 5. Non-goals (locked out)

- No UI component library (Mantine) — raw Tailwind keeps modules portable.
- No codegen for IPC — hand-maintained `bindings/internal.ts` is the contract.
- camcontrol (SolidJS) excluded unless converted to React.
