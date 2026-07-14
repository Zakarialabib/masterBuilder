# Spec — `DatabaseBuilder`

> Dynamic DDL + CRUD + migrations import. The storage engine that powers every
> other builder.

---

## 1. Overview

- **One-line purpose:** create/drop tables at runtime, CRUD rows through a grid,
  and import SQL/DB/JSON — the universal storage layer under all builders.
- **Why it exists:** every app module is CRUD over a schema; building persistence
  once (and safely) removes per-module DB boilerplate. Tied to **phase D**
  (live CRUD) and **phase H** (DDL polish) in `docs/PLAN.md §1.1 / §4`.
- **Layer:** core / storage. Rust engine `src-tauri/src/db/dynamic.rs` ↔
  React UI `src/routes/DatabaseStudio.tsx`, joined by `src/hooks/useDatabase.ts`
  and hand-maintained `src/bindings/internal.ts`.

## 2. Scope

**In scope**
- Create/drop tables dynamically; describe/list tables.
- Row CRUD (insert/update/delete/select) through the grid.
- Schema evolution: add/drop column, add index, add FK (phase H).
- Injection-safe structured reads (`db_query`: filters + order + pagination).

**Out of scope** (locked per `PLAN.md §5`)
- File import (`.sql`/`.db`/`.json`) — see Todo V1.
- Per-module migrations / RBAC / i18n (phase T).
- Auto CRUD UI (that is CrudBuilder, `PLAN.md §1.2`).

## 3. Status & checklist

> Status: `done` for phases D + H + V1 (file import).

- [x] Dynamic DDL: `create_table` / `drop_table` (`dynamic.rs:247`, `dynamic.rs:291`)
- [x] Row CRUD: `select_rows` / `insert_row` / `update_row` / `delete_row` (`dynamic.rs:317`, `:367`, `:395`, `:418`)
- [x] Structured query w/ pagination: `query` caps `limit` 1000 + `offset` (`dynamic.rs:54`, `:101-103`)
- [x] IPC wired front→back with progress + try-catch (`useDatabase.ts:47-148`, `internal.ts:473-497`)
- [x] Phase H schema evolution: `add_index` / `add_column` / `drop_column` / `add_foreign_key` (`dynamic.rs:446-533`, UI `DatabaseStudio.tsx:284-372`)
- [x] V1 file import (`.sql`/`.db`/`.json`) — `db_import_file` IPC + `ImportDropzone.tsx` (staged preview→apply), §37–§38
- [x] V1 dropzone UI lands in `DatabaseStudio` via `ImportDropzone` (§38)

## 4. Architecture & contract

**Security model (no SQL injection).** Every identifier is validated by
`validate_identifier` (`dynamic.rs:136-169`): it rejects the `RESERVED` keyword
denylist (`dynamic.rs:126-132` — includes `ORDER`, `GROUP`, `BY`, `LIMIT`,
`OFFSET`, `AND`, `OR`, `NOT`, `NULL`), enforces `[A-Za-z_][A-Za-z0-9_]*` (max 63).
All values pass through `bind_json` (`dynamic.rs:349-365`) into `?` parameters —
names are quoted, values are bound.

```rust
// dynamic.rs — identifiers validated, values bound as parameters
const RESERVED: &[&str] = &[ "ORDER","GROUP","BY","LIMIT","OFFSET","AND","OR",
  "NOT","NULL", /* + DDL/DML keywords */ ];
pub fn validate_identifier(name: &str) -> Result<(), AppError> { /* allowlist */ }
// query() builds SQL then binds: params.push(bind_json(&f.value));
let limit = req.limit.min(1000).max(1);     // backend pagination cap
sql.push_str(" LIMIT ? OFFSET ?");          // dynamic.rs:101-103
```

**IPC commands (snake_case `db_<verb>_<noun>`; NAMING-CONVENTION §4).** The
real Tauri commands are snake_case; `internal.ts` exposes camelCase wrappers:

| Tauri command | Binding | Backend fn |
|---------------|---------|------------|
| `db_create_table` | `ipc.dbCreateTable` | `create_table` |
| `db_describe_table` | `ipc.dbDescribeTable` | `describe_table` |
| `db_select` | `ipc.dbSelect` | `select_rows` |
| `db_query` | `ipc.dbQuery` | `query` |
| `db_insert` / `db_update` / `db_delete` | `ipc.dbInsert/Update/Delete` | `insert_row`/`update_row`/`delete_row` |
| `db_list_tables` / `db_drop_table` | `ipc.dbListTables`/`dbDropTable` | `list_tables`/`drop_table` |

Plus phase-H DDL: `db_add_index`, `db_add_column`, `db_drop_column`,
`db_add_foreign_key`. Key shapes: `CreateTableRequest { name, columns, drop_if_exists }`
(`dynamic.rs:27`), `TableInfo`/`ColumnMeta` (`dynamic.rs:35`), `QueryRequest`
(from `master_modules::query`).

## 5. Todo (next)

Prioritized next steps, each with acceptance criteria.

- [ ] **V1** — drag-drop `.sql`/`.db`/`.json` into `DatabaseStudio`; done when a
  dropzone runs the safe executor (`run_migrations`, `mod.rs:58-90`) for `.sql`,
  `ATTACH` for `.db`/`.sqlite`, and a `.json` bundle import — all **staged
  preview→apply** with the same progress + try-catch contract as module install
  (`useDatabase.ts` mutation pattern). Add `db_import_*` commands (NAMING §4).
- [ ] **V1-note** — reuse the moved-to-Rust migration runner (smeMaster migrated
  `migrations.ts` → Rust; Simple-Signage ships `DataPortability.ts` for
  JSON bundles). Master exposes a dropzone reusing `run_migrations`
  (`PLAN.md §4.1`, `NAMING-CONVENTION §10`).

## 6. Technical sheet

Single source of truth for identifiers. Mirror `docs/NAMING-CONVENTION.md`.

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Module id | `snake_case` | `module-manifests/<id>.json` |
| IPC commands | `snake_case` | `db_<verb>_<noun>` (e.g. `db_create_table`) |
| Tables | `snake_case` plural, `<mod>_`-prefixed | `crm_contacts`; no `tbl_`/`t_` |
| Columns | `snake_case` | `first_name`, `sent_at` |
| Primary key | `id` | `INTEGER` autoincrement or `TEXT` UUID |
| Foreign key | `<singular>_id` | `contact_id`, `playlist_id` |
| Timestamps | `created_at` / `updated_at` | ISO-8601 or unix-epoch |
| Booleans | `is_*` / `enabled` | stored `0`/`1` (BOOLEAN) |
| Migrations | `NNN_domain.sql` | ordered array, `src-tauri/src/db/migrations/` |
| Migration tracking | `_schema_version` + `_migrations_applied` | framework-owned (leading `_`) |
| Rust types | `PascalCase` | fns `snake_case` |
| TS files | `PascalCase.tsx` | hooks `useDatabase` |

## 7. References

- `docs/PLAN.md` (phases D, H, V1)
- `docs/NAMING-CONVENTION.md` (DB §3, IPC §4, migrations §10)
- engine: `src-tauri/src/db/dynamic.rs`, `src-tauri/src/db/mod.rs`
- UI/hooks: `src/routes/DatabaseStudio.tsx`, `src/hooks/useDatabase.ts`,
  `src/lib/db.ts`, `src/bindings/internal.ts`
