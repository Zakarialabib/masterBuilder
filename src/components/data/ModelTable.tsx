import { useMemo } from "react";
import { useTable, useRows, useInsertRow, useUpdateRow, useDeleteRow } from "@/hooks/useDatabase";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";

type Row = Record<string, unknown> & { id: number };

/**
 * Reusable, dynamic-model-backed CRUD surface. Binds the generic `DataTable`
 * to a runtime table: columns are inferred from the live schema (useTable),
 * every cell edit + row add/delete hits the capability-bus (db_insert /
 * db_update / db_delete). This is the "editable, datable, CRUD" MVP widget —
 * drop it on any page with a table name and it just works.
 */
export function ModelTable({ table, limit = 50 }: { table: string; limit?: number }) {
  const { data: meta } = useTable(table);
  const { data: rows, isLoading } = useRows(table, limit);
  const insert = useInsertRow();
  const update = useUpdateRow();
  const del = useDeleteRow();

  const columns = useMemo<ColumnDef<Row>[]>(() => {
    if (!meta) return [];
    return meta.columns
      .filter((c) => c.name !== "id")
      .map((c) => ({
        key: c.name,
        header: c.name,
        editable: true,
        edit: (_r: Row, commit) => {
          const v = (_r[c.name] ?? "") as string;
          return (
            <input
              autoFocus
              defaultValue={v as string}
              className="w-full rounded border border-[var(--border)] bg-[var(--surface-2)] px-1 py-0.5 text-sm text-[var(--text)] outline-none"
              onBlur={(e) => commit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
            />
          );
        },
        render: (r: Row) => String(r[c.name] ?? ""),
      }));
  }, [meta]);

  const data = (rows?.rows ?? []) as Row[];

  return (
    <DataTable<Row>
      columns={columns}
      rows={data}
      loading={isLoading}
      rowKey={(r) => String(r.id)}
      onCellCommit={(row, key, value) =>
        update.mutate({ table, id: Number(row.id), values: { [key]: value } })
      }
      onRowDelete={(row) => del.mutate({ table, id: Number(row.id) })}
      onRowAdd={() => insert.mutate({ table, values: {} })}
    />
  );
}
