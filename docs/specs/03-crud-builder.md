# Spec — `CrudBuilder`

> Auto-generated CRUD UI + API from any DatabaseBuilder table. Phase F = done;
> phase V2 (filters + pagination wired to backend) = next. Mirror this layout for
> every spec; keep it grounded in code, not prose.

---

## 1. Overview

- **One-line purpose:** from any DatabaseBuilder table, generate a typed list / detail / form CRUD UI + API automatically — zero per-module UI boilerplate.
- **Why it exists:** every app module (CRM contacts, invoices, signage displays) is CRUD over a schema. Build it once and every module reuses the same surface. Phase F row in `docs/PLAN.md` §4.
- **Layer:** builder (frontend) over the dynamic DB engine (`src-tauri/src/db/dynamic.rs`) exposed through `src/hooks/useDatabase.ts`.

## 2. Scope

**In scope**

- Read `db_describe_table`, render table picker, list, inline edit/insert form, delete.
- `like` filter on a single column + `order_by`/`desc` toggle.
- Reuse `useInsertRow` / `useUpdateRow` / `useDeleteRow` mutations (progress + try-catch toast contract).

**Out of scope** (locked per `PLAN.md §5`)

- Multi-filter (and/or, operator) UI — that is V2.
- Pagination controls (`limit`/`offset`) in the list — that is V2.
- `ModelDef`/permission hook wiring — phase P (`ModelBuilder.tsx`).

## 3. Status & checklist

> Status: `done`. Phases F (auto CRUD) + V2 (pagination) are complete per `PLAN.md` and DECISIONS §37/§46.

- [x] **F** — list/detail/forms auto-generated from `db_describe_table` (`src/routes/CrudBuilder.tsx` reads `useTable`, renders grid + `CellForm`).
- [x] **F** — single-column `like` filter + `order_by`/`desc` wired via `useQueryRows` (`CrudBuilder.tsx:115-118`).
- [x] **F** — insert/update/delete mutations reuse `useDatabase` hooks with toast contract (`CrudBuilder.tsx:41-52`, `255`).
- [x] **V2** — `useQueryRows` `limit`/`offset` pagination wired into the list (§37); multi-filter UI also landed (§37).
- [x] **§55** — table-structure builder: New Table modal (`useCreateTable`) plus a table-structure panel with add/drop column (`dbAddColumn` / `dbDropColumn`) and drop table (`useDropTable`), all wired in `src/routes/CrudBuilder.tsx`.

## 4. Architecture & contract

`CrudBuilder` is a pure frontend surface over the dynamic engine. The backend
(`db_query`) already supports multi-filter + pagination; the gap is the frontend.

```tsx
// src/routes/CrudBuilder.tsx:115-118 — current single-column filter, no pagination
const filters =
  filterCol && filterVal
    ? [{ column: filterCol, op: "like", value: `%${filterVal}%` }]
    : undefined;
const rows = useQueryRows(selected, {
  filters,
  order_by: orderBy || undefined,
  desc,
});
```

```ts
// src/hooks/useDatabase.ts:28-43 — useQueryRows opts today carry no limit/offset
export function useQueryRows(
  name: string | null,
  opts: { filters?; order_by?; desc? } = {},
) {
  return useQuery({
    queryKey: ["db", "query", name, JSON.stringify(opts)],
    queryFn: () => ipc.dbQuery({ table: name, filters, order_by, desc }),
  });
}
```

```rust
// src-tauri/src/db/dynamic.rs:54,101-103 — backend already honors limit/offset
let limit = req.limit.min(1000).max(1);
// ...
sql.push_str(" LIMIT ? OFFSET ?");
params.push(SqlValue::Integer(req.offset as i64));
```

`QueryRequest` already carries `filters`/`order_by`/`desc`/`limit`/`offset`
(`crates/modules/src/query.rs:20-32`). So **V2 is frontend-only**: extend
`useQueryRows` opts with `limit`/`offset` and post a real multi-filter list to
`db_query`. No backend change needed.

## 5. Todo (next)

- [ ] **V2.1** — extend `useQueryRows` (`useDatabase.ts`) to accept `limit`/`offset`
      and forward them to `ipc.dbQuery`; add page-size + prev/next controls in
      `CrudBuilder` list. Done when list paginates (e.g. 25/page) with no backend edit.
- [ ] **V2.2** — build a multi-filter UI (add/remove rows; and/or combinator;
      `column`/`op`/`value`; `op` ∈ `= != > < >= <= like` per `dynamic.rs:74-78`)
      that posts `filters[]` to `db_query`. Done when a 2-condition AND/OR query
      filters the list correctly.
- [ ] **V2.3** — reuse the same list + filter + pagination surface for Models
      (`ModelBuilder.tsx`, phase P) so `ModelDef` rows browse identically. Done when
      a model list paginates/filters through the shared component.

## 6. Technical sheet

Single source of truth for identifiers. Mirror `docs/NAMING-CONVENTION.md`.

| Kind         | Name (convention)                      | Notes                                                                                       |
| ------------ | -------------------------------------- | ------------------------------------------------------------------------------------------- |
| IPC commands | `snake_case`                           | `db_<verb>_<noun>` — `db_query`, `db_describe_table`, `db_insert`, `db_update`, `db_delete` |
| Tables       | `snake_case` plural, `<mod>_`-prefixed | `crm_contacts`, `crm_invoices`                                                              |
| Events       | `domain.event`                         | declared in manifest `events[]` (e.g. `db:change`)                                          |
| Rust types   | `PascalCase`                           | `QueryRequest`, `Filter`; fns `snake_case`                                                  |
| TS files     | `PascalCase.tsx`                       | `CrudBuilder.tsx`, `ModelBuilder.tsx`                                                       |
| Hooks        | `useX`                                 | `useQueryRows`, `useTable`, `useInsertRow`                                                  |
| Filter ops   | validated                              | `= != > < >= <= like` (`dynamic.rs:74-78`)                                                  |

## 7. References

- `docs/PLAN.md` (phases F, V2, P)
- `docs/NAMING-CONVENTION.md` (identifiers)
- source: `src/routes/CrudBuilder.tsx`, `src/hooks/useDatabase.ts`
- backend: `src-tauri/src/db/dynamic.rs`, `crates/modules/src/query.rs`
