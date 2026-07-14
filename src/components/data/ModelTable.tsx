import { useState } from "react";
import { useTable, useRows, useInsertRow, useUpdateRow, useDeleteRow } from "@/hooks/useDatabase";
import { useModel } from "@/hooks/useModels";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { ModelForm } from "@/components/data/ModelForm";
import { Plus } from "lucide-react";

/**
 * Reusable editable DataTable bound to a runtime table. Columns are inferred
 * from the live schema; inline edits + add/delete go through the db_*
 * capability-bus. This is the editable / datable / CRUD MVP widget — drop it
 * on a page with a table name and it just works.
 */
export function ModelTable({ table }: { table: string }) {
  const { data: info } = useTable(table);
  const { data: rows, isLoading, refetch } = useRows(table);
  const insertRow = useInsertRow();
  const updateRow = useUpdateRow();
  const deleteRow = useDeleteRow();
  const { data: model } = useModel(table);

  const [adding, setAdding] = useState(false);

  const columns: ColumnDef<Record<string, unknown>>[] = (info?.columns ?? []).map((c) => ({
    key: c.name,
    header: c.name,
    editable: true,
  }));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-[var(--text)]">Rows · {table}</h3>
        <button
          onClick={() => setAdding(true)}
          className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-1 text-xs font-medium text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Add row
        </button>
      </div>

      <DataTable<Record<string, unknown> & { id?: string | number }>
        columns={columns as ColumnDef<Record<string, unknown> & { id?: string | number }>[]}
        rows={(rows ?? []) as (Record<string, unknown> & { id?: string | number })[]}
        loading={isLoading}
        actions
        onCellCommit={(row, key, value) => {
          const id = Number(row.id);
          updateRow.mutate({ table, id, values: { [key]: value } });
        }}
        onRowDelete={(row) => {
          const id = Number(row.id);
          deleteRow.mutate({ table, id });
        }}
      />

      {adding && model && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={() => setAdding(false)}>
          <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5" onClick={(e) => e.stopPropagation()}>
            <h4 className="mb-3 text-sm font-medium text-[var(--text)]">Add row · {table}</h4>
            <ModelForm
              model={model}
              submitLabel="Create"
              onCancel={() => setAdding(false)}
              onSubmit={(values) => {
                insertRow.mutate(
                  { table, values },
                  { onSuccess: () => { refetch(); setAdding(false); } },
                );
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
