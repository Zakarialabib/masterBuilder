# DataTable & dynamic CRUD

The editable `DataTable` is the reusable grid that powers every data surface
in Master (DatabaseStudio, CrudBuilder, ModelBuilder). It is **data-source
agnostic** — pass rows + commit callbacks, and it renders/sorts/edits/deletes.

## `DataTable` (generic)

`src/components/data/DataTable.tsx`

- Editable columns (`editable: true`) get a built-in `EditableCell` editor
  (input + **Enter/Esc** commit/cancel) — the reusable inline-edit pattern
  both smeMaster and Simple-Signage flag as ad-hoc and recommend extracting.
  Custom editors via `column.edit(row, onCommit)`.


```ts
interface ColumnDef<T> {
  key: keyof T & string;
  header: string;
  render?: (row: T) => ReactNode;          // custom display
  edit?: (row: T, onCommit: (v: unknown) => void) => ReactNode; // inline editor
  editable?: boolean;
  width?: string;
}

<DataTable<T>
  columns={columns}
  rows={rows}
  loading={loading}
  onCellCommit={(row, key, value) => {/* persist */}}
  onRowDelete={(row) => {/* delete */}}
  onRowAdd={() => {/* add */}}
  actions={true}
/>
```

Features: client-side header sorting, inline edit (click a cell → `edit`
widget → commit), per-row delete/add, loading + empty states, full theme
adaptation via CSS vars.

## `ModelTable` (dynamic-model bound)

`src/components/data/ModelTable.tsx` — wraps `DataTable` and binds it to a
runtime table through the capability-bus:

```ts
<ModelTable table="contact" />
```

- Columns are inferred from the live schema (`useTable`).
- Every cell edit → `db_update`; add → `db_insert`; delete → `db_delete`.
- This is the **editable / datable / CRUD MVP** widget: drop it on any page
  with a table name and it just works (used by DatabaseStudio).

## Capability gating

All writes go through the host `db_*` IPC, which the `CapabilityGate`
(Phase Q, deny-by-default) checks against the caller's declared capabilities.
So an editable grid can only mutate tables the active module is allowed to.

## Tests

- `src/components/data/DataTable.test.tsx` — render, sort, edit-commit,
  delete, empty state (5 tests).
- Host: `src-tauri/tests/models.rs` covers the dynamic engine end-to-end
  (define → build table → CRUD roundtrip + FK + schema evolution).
