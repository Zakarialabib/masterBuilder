# Developer Guide — for AI Agents

This guide is written so an AI coding agent (Claude Code, Codex, Hermes subagent, etc.) can
extend Master safely **without prior context**. Follow it literally.

---

## 0. Quick Orientation

- Rust binary lives in `src-tauri/src/`. Frontend in `src/`. Shared module SDK in `crates/modules/`.
- The app is a **Tauri v2 + React 19 + Tailwind 4** desktop core.
- Goal: be a self-contained modular foundation that Master's modules build on.

## 1. Common Commands (run from repo root `master/`)

| Task                                    | Command                                                   |
| --------------------------------------- | --------------------------------------------------------- |
| Frontend dev server (browser, mock IPC) | `npm run dev`                                             |
| Type-check frontend                     | `npx tsc --noEmit`                                        |
| Frontend production build               | `npx vite build`                                          |
| Rust type-check                         | `cargo check`                                             |
| Full Tauri dev (Rust + webview)         | `npm run tauri dev` (== `cargo tauri dev` in `src-tauri`) |
| Rust clippy (warnings as errors later)  | `cargo clippy`                                            |
| Frontend tests                          | `npm test` (vitest)                                       |
| Android init                            | `npm run tauri android init` (configured in tauri.conf)   |
| Code generator (artisan-like)           | `npm run make <cmd> [args]`                               |

> No `pnpm` on this machine — use `npm`. `cargo` + `cargo-tauri` 2.11.4 are installed.

## 2. IPC Contract (READ THIS before adding a command)

We **hand-maintain** the IPC types in `src/bindings/internal.ts` instead of using
`tauri-specta` codegen. Reason: full control, no codegen step, skeleton compiles deterministically.

To add a new command:

1. Add an async `#[tauri::command]` in `src-tauri/src/ipc/mod.rs` that returns `Result<T, AppError>`.
   - **Rule:** any command that takes `tauri::State<'_, AppState>` (sync OR async) MUST return
     `Result<_, AppError>`. Pure-value commands (e.g. `ping`) may return `T` directly.
   - Register it in `generate_handler!([...])` inside `lib.rs`.
2. Add the matching TypeScript type + wrapper in `src/bindings/internal.ts`:
   - Add the return type to the `export interface` block.
   - Add an entry to the `ipc` object calling `invoke<T>("cmd_name", { ...args })`.
   - If the command needs a browser mock, add a `case` in `browserMock()`.
3. Consume it via a hook in `src/hooks/index.ts` (wrap with `useQuery`/`useMutation`).

Example (Rust):

```rust
#[tauri::command]
pub async fn echo(msg: String) -> Result<String, AppError> {
    Ok(msg)
}
```

Example (TS bindings):

```ts
export interface EchoResult { /* ... */ }
// in `ipc` object:
echo: (msg: string) => invoke<string>("echo", { msg }),
```

## 3. Adding a Core Service (Rust)

Pattern: `src-tauri/src/<name>/mod.rs` exposing a struct stored in `AppState`
(`src-tauri/src/app_state.rs`). Add the field to `AppState`, construct it in `lib.rs::run`,
and expose via IPC commands in `ipc/mod.rs`.

State rule: everything behind `Arc<>` in `AppState` must be `Send + Sync`. For DB access,
store the `DbPool` (cloneable, Send+Sync) and acquire a connection per call — **never** store a
raw `DbConn` in managed state.

## 4. Adding a Module (the portable unit)

A module = a JSON manifest in `module-manifests/<id>.json` + (optionally) a Rust impl in
`crates/modules/` following `master-modules` traits. The registry (`src-tauri/src/modules/mod.rs`)
scans the folder, exposes `ModuleInfo` to the frontend, and runs the real `start`/`stop`/`restart`
lifecycle (persisted status, capability-gated).

```json
{
  "id": "my_module",
  "name": "My Module",
  "manifest_version": 1,
  "version": "0.1.0",
  "classification": "optional",
  "dependencies": [],
  "tables": [],
  "events": [],
  "config_fields": [],
  "capabilities": [],
  "always_active": false
}
```

Today the registry shows these as `registered`/`active` (infrastructure ones marked
`always_active` become `active` at boot via `start_active()`). The full sidecar/standalone
transport + a shared `modules.db` module store are later phases (N/O).

## 5. Frontend Conventions

- Path alias `@/` → `src/`. Use it everywhere.
- State: `zustand` stores in `src/stores/` (session, ui). Server/IPC state: TanStack Query in `src/hooks/`.
- Routing: `react-router-dom` v7 (matches the Simple-Signage reference pattern). Routes in `src/routes/`.
- Styling: Tailwind 4 utility classes; dark theme default (`html.dark`). No Mantine.
- Icons: `lucide-react`.
- Drag-and-drop: `@dnd-kit/*` (matches the sibling reference patterns).
- **Laravel-inspired core** (`src/lib/`): `bus.ts` is a typed pub/sub event bus (strict against
  `MasterEventMap` in `events.ts`); `model.ts` exposes `defineModel(table, fields)` for validated
  CRUD over `ipc.db*`; `useModel.ts` / `useBus.ts` are the React bindings; `manifest.ts` holds the
  zod `moduleManifestSchema`. Generate scaffolding with `npm run make` (`make:module|model|event|
table|page|component`).
- **Schema-driven forms** (`src/components/data/`): `validation.ts` defines `FieldSchema` /
  `FieldType` (incl. `repeatable` for nested sub-records); `ValidatedForm` + `ValidatedField` render
  any field schema with inline validation, and `ModuleRecordForm` wraps them in modal chrome. All
  module pages and the Settings ModulesPanel build their forms from this engine.

## 6. Dynamic Database (the "create/modify tables" requirement)

`src/routes/DatabaseStudio.tsx` models tables + columns in the frontend and previews the
`CREATE TABLE` SQL. The Rust backend is **already implemented**: `db_create_table` /
`db_drop_table` / `db_add_index` / `db_add_column` / `db_drop_column` / `db_add_foreign_key`
in `src-tauri/src/db/dynamic.rs`, plus `db_import_file` (`.sql` / `.db` / `.json` import) and the
structured `db_query` / `db_insert` / `db_update` / `db_delete` row API. The schema model type
lives in `src/lib/db.ts`. For validated, model-shaped CRUD, prefer `defineModel` / `useModel`
(`src/lib/model.ts`, `src/lib/useModel.ts`) — they reuse the same `ipc.db*` surface and the
`validation.ts` engine, so a model's rules equal its form's rules.

## 7. Block Editor (drag-and-drop page builder)

`src/routes/BlockEditor.tsx` — dnd-kit canvas, ready templates, blocks serialize to JSON.
This is the portable page-builder abstraction Master uses for page composition. Keep block props as
`Record<string, string>` to stay serializable.

## 8. Gotchas (learned the hard way)

- `cargo` workspace member paths in `src-tauri/Cargo.toml` are relative to `src-tauri/`
  (use `../crates/modules`, NOT `../../crates/modules`).
- `rusqlite` + `r2d2_sqlite` versions must align (currently `rusqlite 0.31` + `r2d2_sqlite 0.24`).
- `async_trait` must be imported for `AuthProvider` impls.
- `tracing_subscriber` needs `use tracing_subscriber::prelude::*;` for `.with()`.
- Never store `DbConn` in `AppState` (not `Send+Sync`); store `DbPool`.
- Tauri async commands capturing `State` MUST return `Result<_, AppError>`.
- `lucide-react` has no `Button` export — use `Square` or another icon.
- TS `Record<string,string>` literals with differing keys widen to a union — annotate the
  variable `: Record<string, string>` or cast the literal `as Record<string, string>`.

## 9. Verification Gates (before claiming "done")

1. `cargo check` clean. 2. `npx tsc --noEmit` clean. 3. `npx vite build` succeeds.
2. New IPC command has a matching TS binding + `browserMock` case + hook.
3. `AppError` variants unchanged unless intentionally extended (mirrors `errors.json`).

## 10. Scaffolding a new plugin crate (copy plugin-notes)

Gate 3 convention (`docs/specs/11-plugin-architecture-evolution.md`): each
extracted plugin lives in `crates/plugin-<kebab>/`, depends ONLY on
`master-modules`, and is feature-gated in `src-tauri/Cargo.toml` (default ON).
Pilot/template: `crates/plugin-notes/`.

1. **Copy** `crates/plugin-notes/` → `crates/plugin-<name>/`. In its
   `Cargo.toml` set `name = "plugin-<name>"`; in `src/lib.rs` rename
   `NotesModule` → `<Name>Module` and set `MODULE_ID` to the snake_case module
   id (must match `module-manifests/<id>.json`).
2. **Workspace member**: add `"crates/plugin-<name>"` to root `Cargo.toml`
   `[workspace] members`.
3. **Optional dep + feature** in `src-tauri/Cargo.toml`:
   `plugin-<name> = { path = "../crates/plugin-<name>", optional = true }`,
   then `plugin-<name> = ["dep:plugin-<name>"]` under `[features]` and add it
   to `default`.
4. **Registration** in `src-tauri/src/modules/mod.rs` (the `match id.as_str()`
   arm inside `scan`), cfg-gated:
   `#[cfg(feature = "plugin-<name>")] "<id>" => Arc::new(plugin_<name>::<Name>Module::new()),`
   With the feature off, the manifest falls back to `EmbeddedModule`.
5. **Verify both ways**:
   `cargo check --workspace` ·
   `cargo check -p master --no-default-features` ·
   `cargo test -p plugin-<name>` ·
   `npx tsc --noEmit -p tsconfig.json`.
