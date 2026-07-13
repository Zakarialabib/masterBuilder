import { useState } from "react";
import { Database, Plus, Trash2, Table2, RefreshCw } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { ColumnDef } from "@/bindings/internal";
import { useTables, useTable, useRows, useCreateTable, useDropTable, useInsertRow, useDeleteRow } from "@/hooks/useDatabase";
import { notify } from "@/stores/notifications";

const TYPES = ["TEXT", "INTEGER", "REAL", "BOOLEAN", "BLOB"] as const;

export function DatabaseStudio() {
  const tables = useTables();
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [tblName, setTblName] = useState("");
  const [cols, setCols] = useState<ColumnDef[]>([
    { name: "title", type: "TEXT", nullable: false, primary_key: false, unique: false },
  ]);
  const [newRow, setNewRow] = useState<Record<string, string>>({});

  const info = useTable(selected);
  const rows = useRows(selected);

  const createTable = useCreateTable();
  const dropTable = useDropTable();
  const insertRow = useInsertRow();
  const deleteRow = useDeleteRow();

  const addCol = () =>
    setCols((c) => [...c, { name: "", type: "TEXT", nullable: false, primary_key: false, unique: false }]);

  const submitCreate = async () => {
    try {
      if (!tblName.trim()) {
        notify.error("Name required", "Table name cannot be empty.");
        return;
      }
      if (cols.some((c) => !c.name.trim())) {
        notify.error("Column name required", "Every column needs a name.");
        return;
      }
      await createTable.mutateAsync({
        name: tblName.trim(),
        columns: cols.map((c) => ({ ...c, name: c.name.trim() })),
        drop_if_exists: false,
      });
      setTblName("");
      setCols([{ name: "title", type: "TEXT", nullable: false, primary_key: false, unique: false }]);
      setCreating(false);
      setSelected(tblName.trim());
    } catch {
      /* error toast already shown */
    }
  };

  const submitInsert = async () => {
    if (!selected || !info.data) return;
    try {
      const values: Record<string, unknown> = {};
      for (const col of info.data.columns) {
        if (col.pk) continue;
        const raw = newRow[col.name] ?? "";
        values[col.name] = col.type === "INTEGER" || col.type === "REAL"
          ? Number(raw)
          : col.type === "BOOLEAN"
          ? raw === "true"
          : raw;
      }
      await insertRow.mutateAsync({ table: selected, values });
      setNewRow({});
    } catch {
      /* error toast already shown */
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">
      {/* Sidebar: tables */}
      <div className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold">Tables</span>
          <button
            onClick={() => setCreating((v) => !v)}
            className="rounded bg-violet-600 px-2 py-1 text-xs hover:bg-violet-500"
          >
            <Plus className="inline h-3.5 w-3.5" /> New
          </button>
        </div>

        {creating && (
          <div className="mb-3 space-y-2 rounded border border-violet-500/40 bg-violet-500/5 p-2">
            <input
              value={tblName}
              onChange={(e) => setTblName(e.target.value)}
              placeholder="table_name"
              className="w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm"
            />
            {cols.map((c, i) => (
              <div key={i} className="flex gap-1">
                <input
                  value={c.name}
                  onChange={(e) =>
                    setCols((cs) => cs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                  }
                  placeholder="col"
                  className="w-24 rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                />
                <select
                  value={c.type}
                  onChange={(e) =>
                    setCols((cs) =>
                      cs.map((x, j) => (j === i ? { ...x, type: e.target.value } : x))
                    )
                  }
                  className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                >
                  {TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <label className="flex items-center gap-1 text-[10px]">
                  <input
                    type="checkbox"
                    checked={c.primary_key}
                    onChange={(e) =>
                      setCols((cs) =>
                        cs.map((x, j) => (j === i ? { ...x, primary_key: e.target.checked } : x))
                      )
                    }
                  />
                  PK
                </label>
                <button
                  onClick={() => setCols((cs) => cs.filter((_, j) => j !== i))}
                  className="text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button onClick={addCol} className="text-xs text-violet-300">
              + add column
            </button>
            <button
              onClick={submitCreate}
              className="w-full rounded bg-violet-600 py-1 text-xs font-medium hover:bg-violet-500"
            >
              Create table
            </button>
          </div>
        )}

        <div className="space-y-1">
          {tables.data?.map((t) => (
            <div
              key={t}
              className={`group flex items-center justify-between rounded px-2 py-1 text-sm ${
                selected === t ? "bg-violet-600/30" : "hover:bg-neutral-800"
              }`}
            >
              <button onClick={() => setSelected(t)} className="flex items-center gap-2">
                <Table2 className="h-3.5 w-3.5 opacity-60" />
                {t}
              </button>
              <button
                onClick={() => dropTable.mutateAsync(t)}
                className="opacity-0 group-hover:opacity-100 text-rose-400"
                title="drop table"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {tables.isLoading && <div className="px-2 py-1 text-xs opacity-50">loading…</div>}
        </div>
      </div>

      {/* Main: CRUD grid */}
      <div className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-3">
        {!selected ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-16 text-center text-neutral-400">
            <Database className="h-10 w-10 opacity-40" />
            <p className="text-sm">Select a table, or create one on the left.</p>
            <button
              onClick={() => setCreating(true)}
              className="rounded bg-violet-600 px-3 py-1.5 text-sm hover:bg-violet-500"
            >
              <Plus className="inline h-4 w-4" /> New table
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{selected}</h2>
              <span className="text-xs opacity-60">
                {info.data?.row_count ?? 0} rows · {info.data?.columns.length ?? 0} cols
              </span>
            </div>

            {/* Insert row */}
            {info.data && (
              <div className="flex flex-wrap items-end gap-2 rounded border border-neutral-800 bg-neutral-950/50 p-2">
                {info.data.columns
                  .filter((c) => !c.pk)
                  .map((c) => (
                    <input
                      key={c.name}
                      value={newRow[c.name] ?? ""}
                      onChange={(e) => setNewRow((r) => ({ ...r, [c.name]: e.target.value }))}
                      placeholder={c.name}
                      className="w-28 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs"
                    />
                  ))}
                <button
                  onClick={submitInsert}
                  className="rounded bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-500"
                >
                  <Plus className="inline h-3.5 w-3.5" /> Insert
                </button>
              </div>
            )}

            {/* Rows table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase opacity-60">
                    {rows.data?.columns.map((c) => (
                      <th key={c} className="border-b border-neutral-800 px-2 py-1">
                        {c}
                      </th>
                    ))}
                    <th className="border-b border-neutral-800 px-2 py-1" />
                  </tr>
                </thead>
                <tbody>
                  {rows.data?.rows.map((row: Record<string, unknown>, i) => (
                    <tr key={i} className="hover:bg-neutral-800/40">
                      {rows.data.columns.map((c) => (
                        <td key={c} className="border-b border-neutral-900 px-2 py-1">
                          {String(row[c] ?? "")}
                        </td>
                      ))}
                      <td className="border-b border-neutral-900 px-2 py-1 text-right">
                        <button
                          onClick={() => deleteRow.mutateAsync({ table: selected, id: Number(row.id) })}
                          className="text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.data?.rows.length === 0 && (
                    <tr>
                      <td colSpan={99} className="px-2 py-6 text-center text-xs opacity-50">
                        No rows yet — insert one above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <button
              onClick={() => {
                rows.refetch();
                info.refetch();
              }}
              className="text-xs text-neutral-400 hover:text-neutral-200"
            >
              <RefreshCw className="inline h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
