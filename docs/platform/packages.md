> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# Packages & Crates Analysis (for Modularity)

> Analyzed via the **context7** MCP against current upstream docs. The single
> overarching project goal is **MODULARITY** — every feature must be a pluggable
> module, not a fork. This document recommends which crates/packages best serve
> that goal and how to wire them.

---

## Verdict — recommended stack

| Concern | Crate / Package | Decision | Why it serves modularity |
|---------|----------------|----------|--------------------------|
| Backend module primitive | **Tauri plugin system** | ✅ Adopt as the module primitive | `setup` hook *is* the module lifecycle; each plugin owns its state |
| Compile-time discovery | **`inventory`** | ✅ Adopt | `submit!` from any crate → no central registry to maintain |
| Typed IPC seam | **`tauri-specta` + `specta`** | ✅ Keep | Single source of truth; commands groupable per module |
| Dynamic DB | **`rusqlite` + `rusqlite_migration`** | ✅ Keep + refine | Migrations for core schema; separate dynamic DDL for user tables |
| Block-editor DnD | **`@dnd-kit/core` + `@dnd-kit/sortable`** | ✅ Keep | Multi-container sortable = block layout model |
| UI components | **Mantine v7 + Tailwind** | ✅ Keep (as built) | Not core to modularity |
| Client/server state | **Zustand + TanStack Query** | ✅ Keep | Not core to modularity |

---

## 1. Tauri plugin system — the module primitive

Each core-essentials and app module should be modeled as a **Tauri plugin**. The
plugin lifecycle maps directly onto our `ModuleStatus` state machine.

```rust
use tauri::{plugin::{Builder, TauriPlugin}, Runtime, Manager};
use serde::Deserialize;

#[derive(Deserialize)]
pub struct Config { timeout: usize }

pub fn init<R: Runtime>() -> TauriPlugin<R, Config> {
    Builder::<R, Config>::new("db")
        .setup(|app, api| {
            // Registered ──▶ Starting ──▶ Active happens here
            app.manage(DbPool::open(api.config())?);
            Ok(())
        })
        .build()
}
```

| Tauri plugin phase | Our `ModuleStatus` |
|--------------------|--------------------|
| linked + `Builder::new` | `Registered` |
| `setup` running | `Starting` |
| `setup` returns `Ok` | `Active` |
| `setup` errors | `Failed` |

**Recommendation:** keep `master_modules` as the Tauri-free SDK crate, but express
each *real* module (Sub-project #2/#3) as a Tauri plugin that depends on it.
Embedded mode = in-process plugin; sidecar/standalone = the same crate compiled
into a separate binary (transport seam from [Module System](./MODULE-SYSTEM.md)).

---

## 2. `inventory` — compile-time self-registration

This is the cleanest way to get **zero-central-registry** module discovery. A
module *declares itself* from anywhere in the linked codebase.

```rust
// in master_modules: define the descriptor type
pub struct Module { pub id: &'static str, pub name: &'static str, /* ... */ }
inventory::collect!(Module);

// in any module crate: self-register at link time
inventory::submit! { Module { id: "db", name: "Database" } }

// at boot: iterate everything that was submitted
for m in inventory::iter::<Module> {
    println!("discovered module: {}", m.id);
}
```

**How this changes our architecture:** today `modules/mod.rs` *scans JSON files*
from `module-manifests/`. `inventory` lets modules self-register at compile time
instead — no filesystem walk, no central list. The JSON manifests can remain as
*human-readable metadata* (tables/events/config) while `inventory` handles
discovery of compiled modules.

| Pros | Cons |
|------|------|
| No central registry to maintain | Compile-time only — a module dropped in after build needs a recompile |
| Link-time guarantees (missing module = link error, not runtime surprise) | Can't load a 3rd-party module without it being in the workspace |
| Plays perfectly with the workspace + `master_modules` design | Runtime-only modules need the sidecar/`libloading` path instead |

**Recommendation:** adopt `inventory` for *compiled* module discovery in
Sub-project #2; keep JSON manifests for declarative metadata.

---

## 3. `tauri-specta` + `specta` — the typed seam

Already in use; the docs confirm the pattern and show per-module command grouping.

```rust
use tauri_specta::{collect_commands, Builder};
use specta_typescript::Typescript;

#[tauri::command]
#[specta::specta]
fn db_query(sql: String) -> Result<Vec<Row>, AppError> { /* ... */ }

let mut builder = Builder::<tauri::Wry>::new()
    .commands(collect_commands![
        db_query,
        db::create_table,   // group a module's commands together
        auth::login,
    ]);

#[cfg(debug_assertions)]
builder.export(Typescript::default(), "../src/bindings/internal.ts").unwrap();

tauri::Builder::default()
    .invoke_handler(builder.invoke_handler())
    .setup(move |app| { builder.mount_events(app); Ok(()) })
```

**Recommendation:** keep. Group each module's commands in `collect_commands![]`
so the generated `internal.ts` mirrors the module layout. This keeps the IPC seam
the *only* place Rust meets React — the core modularity rule from
[Workflow §0](./WORKFLOW.md).

---

## 4. `@dnd-kit` — the block editor

The block editor is a **multi-container sortable**: each "zone" is a droppable,
blocks are sortable items that move across zones.

```jsx
import { DragDropProvider } from '@dnd-kit/react';
import { move } from '@dnd-kit/helpers';

function Editor({ zones }) {
  return (
    <DragDropProvider onDragOver={(e) => setZones((z) => move(z, e))}>
      {Object.entries(zones).map(([zone, blocks]) => (
        <Droppable key={zone} id={zone}>
          {blocks.map((b) => <SortableBlock key={b.id} id={b.id} />)}
        </Droppable>
      ))}
    </DragDropProvider>
  );
}
```

> Note: the unified `@dnd-kit/react` API is the newest; our `BlockEditor.tsx`
> uses the stable `@dnd-kit/core` + `@dnd-kit/sortable` combo, which expresses
> the same multi-container model. **Keep what we have** — it's the documented
> stable path; the `move` helper is the mental model.

**Recommendation:** keep `@dnd-kit/core`+`@dnd-kit/sortable`. A block = a
serializable unit; a zone = a droppable; layouts = JSON portable across the two
apps ([Workflow §4](./WORKFLOW.md)).

---

## 5. `rusqlite` + `rusqlite_migration` — migrations vs dynamic DDL

Migrations evolve the **core** schema atomically via SQLite's `user_version`:

```rust
use rusqlite_migration::{Migrations, M};
let migrations = Migrations::new(vec![
    M::up("CREATE TABLE animals (name TEXT);").down("DROP TABLE animals;"),
    M::up("CREATE TABLE food (name TEXT);").down("DROP TABLE food;"),
]);
migrations.to_latest(&mut conn)?;   // apply all
// migrations.to_version(&mut conn, 1); // or roll back
```

**Critical distinction for modularity:** `rusqlite_migration` is for the *fixed*
core schema. **User-defined / module-defined tables** (the "create tables
dynamically" brief) must NOT live in the migration chain — they are runtime DDL
(`CREATE TABLE IF NOT EXISTS "<safe_id>"`) tracked in the `db` module's metadata,
not in `user_version`. Mixing them breaks rollback and migration ordering.

| Concern | Mechanism |
|---------|-----------|
| Core schema (system, config, users, sessions) | `rusqlite_migration` |
| Module-seeded tables | migration *or* module `setup`, decided per module |
| End-user dynamic tables | separate dynamic-DDL command, metadata in `db` module |

---

## What to adopt now (Sub-project #2 backlog)

1. **`inventory`** for compiled module discovery (replaces/augments the JSON scan).
2. **Model modules as Tauri plugins**; `setup` = `Starting→Active`.
3. **Separate dynamic DDL from migrations** so user tables never pollute `user_version`.
4. **Group per-module commands** in `collect_commands![]` to mirror module layout in `internal.ts`.

## Pros / Cons — overall package choices

| Choice | Pros | Cons |
|--------|------|------|
| Tauri plugins as modules | Canonical, lifecycle-built-in, per-plugin state | In-process crash affects host (mitigated by sidecar mode) |
| `inventory` discovery | No central registry, link-time safety | Compile-time only; runtime plugins need sidecar/`libloading` |
| `tauri-specta` seam | Types can't drift, per-module grouping | Generated file is gitignored (regenerate on build) |
| `rusqlite_migration` | Atomic, reversible, simple | Must keep dynamic tables out of it |
| `@dnd-kit` block editor | Accessible, multi-container, portable JSON | State/serialization discipline required |
