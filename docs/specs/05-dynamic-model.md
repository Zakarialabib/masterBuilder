# Spec — `dynamic-model`

> The Dynamic Model abstraction: define a `ModelDef` once, get a DB table + auto
> CRUD form + query/insert API + permission hook. Grounded in `crates/modules/src/model.rs`,
> `src-tauri/src/models/mod.rs`, `src/routes/ModelBuilder.tsx`. Phase **P** of `PLAN.md`.

---

## 1. Overview

- **One-line purpose:** a single `ModelDef` declaration generates four surfaces at once — a DB table, an auto CRUD form, a typed query/insert API, and a permission hook.
- **Why it exists:** the convergence of DatabaseBuilder + CrudBuilder into one declarative model (the Frappe-Doctype / Strapi-content-type leap). It is the phase that turns Master from "three builders" into "an app platform". See `PLAN.md` phase **P**.
- **Layer:** module (shared SDK type in `master_modules`) + backend registry (`src-tauri`) + builder DX layer (`src`).

## 2. Scope

**In scope**
- `ModelDef` / `ModelField` / `TableSpec` shapes and their SQL/UI mapping.
- One `ModelDef` persisted to the `models` table, then provisioned into a live DB table.
- UI to author models and build their tables (`ModelBuilder.tsx` + `useModels.ts`).
- Declarative permission surface (`ModelPermissions`) ready for RBAC binding.

**Out of scope** (locked per `PLAN.md §5`)
- Capability enforcement / Ed25519 signing (phase **Q**).
- RBAC / workspace binding of the permission hook (phase **T**).
- Models auto-surfacing in the CrudBuilder list (V2) and the Setup Wizard (V5).

## 3. Status & checklist

> Status: `done`. Phase P row from `PLAN.md`: "one `ModelDef` yields DB table + auto CRUD form + query/insert API + permission hook".

- [x] Shared `ModelDef` shape + validation (`crates/modules/src/model.rs`)
- [x] `ModelRegistry` persists defs to `models` table + provisions table via `create_table` (`src-tauri/src/models/mod.rs`)
- [x] IPC commands `model_list` / `model_get` / `model_save` / `model_ensure_table` / `model_delete` (`src-tauri/src/ipc/mod.rs`)
- [x] `ModelBuilder.tsx` authoring UI + `useModels` / `useSaveModel` / `useEnsureModelTable` / `useDeleteModel` (`src/routes/ModelBuilder.tsx`, `src/hooks/useModels.ts`)
- [x] Field types map 1:1 to SQL column types + form widgets (`FieldType::sql_type` / `widget`)

## 4. Architecture & contract

A `ModelDef` is the single source of truth. It validates, then both (a) persists as JSON to the `models` table and (b) compiles to a `TableSpec` the host turns into `CREATE TABLE`.

```rust
// crates/modules/src/model.rs
pub struct ModelDef {
    pub id: String,            // stable id == DB table name
    pub label: String,
    pub description: String,
    pub fields: Vec<ModelField>,
    pub permissions: ModelPermissions,
    pub suite: String,         // business | signage | infrastructure | cross
}

pub struct ModelField {
    pub name: String,
    pub field_type: FieldType, // Text|Integer|Real|Boolean|Blob|Reference
    pub label: String,
    pub nullable: bool,
    pub unique: bool,
    pub references: Option<String>,  // target model id for Reference
    pub placeholder: Option<String>,
}

// a ModelDef -> SDK-portable table shape, consumed by the host's create_table
impl ModelDef {
    pub fn validate(&self) -> Result<(), String> { /* id + fields + references checks */ }
    pub fn to_table_spec(&self, drop_if_exists: bool) -> TableSpec { ... }
}
```

Provisioning (backend half): `ModelRegistry::save` validates + upserts JSON; `ensure_table` calls `def.to_table_spec()` then `db::dynamic::create_table` (`src-tauri/src/models/mod.rs:33-67`). The implicit `id` PK is added by the host `create_table` if absent.

IPC contract (`snake_case`, `model_*`):
- `model_list() -> Vec<ModelDef>`
- `model_get(id) -> ModelDef`
- `model_save(def) -> ()` — validate + persist
- `model_ensure_table(id, drop_if_exists?) -> ()` — build the table
- `model_delete(id) -> ()`

UI contract: `useModels` → `ipc.modelList()`; `useSaveModel` → `ipc.modelSave(def)` (invalidates `["models","list"]`); `useEnsureModelTable` → `ipc.modelEnsureTable(id, drop)` (invalidates `["db","tables"]`). `ModelBuilder.tsx` renders a field grid (name/label/type/references/required) and emits a `ModelDef` with `permissions: { entitlement: null }`.

## 5. Todo (next)

- [ ] **N1** — Models surface in the CrudBuilder list (V2); done when `CrudBuilder` lists provisioned models alongside DatabaseBuilder tables.
- [ ] **N2** — Models contribute a step in the Setup Wizard (V5); done when the wizard walks Data Model (Model Builder) and emits a manifest+config.
- [ ] **N3** — Permission hook binds to RBAC (phase T); done when `ModelPermissions.{read,write}_capability` + `entitlement` are enforced deny-by-default via the capability-bus.

## 6. Technical sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Rust types | `PascalCase` | `ModelDef`, `ModelField`, `TableSpec`, `ColumnSpec`, `FieldType`, `ModelPermissions` |
| Rust fns | `snake_case` | `validate`, `to_table_spec`, `sql_type`, `widget` |
| Registry | `PascalCase` | `ModelRegistry` (`src-tauri/src/models/mod.rs`) |
| Tables | `snake_case` plural, `<mod>_`-prefixed | `models` registry table; model `id` == table name |
| IPC commands | `snake_case` | `model_list`, `model_get`, `model_save`, `model_ensure_table`, `model_delete` (+ `db_*` dynamic DDL) |
| Events | `domain.event` | reserved for phase S automation on model/table change |
| TS files | `PascalCase.tsx` | `ModelBuilder.tsx` |
| TS hooks | `useX` | `useModels`, `useSaveModel`, `useEnsureModelTable`, `useDeleteModel` |

## 7. References

- `docs/PLAN.md` (phase P row + V2/V5 + phase T)
- `docs/NAMING-CONVENTION.md` (identifiers: Rust `PascalCase`/fns `snake_case`; tables `snake_case` plural + prefix; IPC `db_*`/`model_*`; events `domain.event`)
- source: `crates/modules/src/model.rs`, `src-tauri/src/models/mod.rs`, `src-tauri/src/ipc/mod.rs`, `src/routes/ModelBuilder.tsx`, `src/hooks/useModels.ts`
