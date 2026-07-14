import { useState } from "react";
import { Database, Plus, Trash2, Table2, RefreshCw, KeyRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/bindings/internal";
import type { ColumnDef } from "@/bindings/internal";
import { useTables, useTable, useCreateTable, useDropTable, useInsertRow } from "@/hooks/useDatabase";
import { ModelTable } from "@/components/data/ModelTable";
import { DataList } from "@/components/ui/DataList";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { notify } from "@/stores/notifications";

const TYPES = ["TEXT", "INTEGER", "REAL", "BOOLEAN", "BLOB"] as const;

export function DatabaseStudio() {
  const tables = useTables();
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [tblName, setTblName] = useState("");
  const [pendingDrop, setPendingDrop] = useState<string | null>(null);
  const [cols, setCols] = useState<ColumnDef[]>([
    { name: "title", type: "TEXT", nullable: false, primary_key: false, unique: false },
  ]);
  const [newRow, setNewRow] = useState<Record<string, string>>({});

  const info = useTable(selected);

  const createTable = useCreateTable();
  const dropTable = useDropTable();
  const insertRow = useInsertRow();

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

        <DataList
          items={tables.data ?? []}
          keyOf={(t) => t}
          selectedId={selected ?? undefined}
          onSelect={(t) => setSelected(t)}
          emptyMessage="No tables yet."
          renderItem={(t) => (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="flex items-center gap-2 truncate">
                <Table2 className="h-3.5 w-3.5 opacity-60" />
                {t}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingDrop(t);
                }}
                className="opacity-0 group-hover:opacity-100 text-rose-400"
                title="drop table"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          className="max-h-72 overflow-y-auto"
        />
        {tables.isLoading && <div className="px-2 py-1 text-xs opacity-50">loading…</div>}

        <ConfirmDialog
          open={pendingDrop !== null}
          title="Drop table?"
          message={`Permanently drop table "${pendingDrop}" and all its rows?`}
          confirmLabel="Drop"
          onConfirm={() => {
            if (pendingDrop !== null) {
              dropTable.mutateAsync(pendingDrop).catch(() => {});
              if (selected === pendingDrop) setSelected(null);
            }
            setPendingDrop(null);
          }}
          onCancel={() => setPendingDrop(null)}
        />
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

            {/* Rows table — reusable editable DataTable bound to this table */}
            <ModelTable table={selected} />

            {/* Schema evolution (phase H) */}
            <SchemaTools table={selected} onChanged={() => info.refetch()} />

            <button
              onClick={() => info.refetch()}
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

function SchemaTools({ table, onChanged }: { table: string; onChanged: () => void }) {
  const qc = useQueryClient();
  const [col, setCol] = useState("");
  const [colType, setColType] = useState("TEXT");
  const [idxCols, setIdxCols] = useState("");
  const [refTable, setRefTable] = useState("");
  const [refCol, setRefCol] = useState("");

  const run = async (label: string, fn: () => Promise<unknown>) => {
    const id = notify.progress(label, table);
    try {
      await fn();
      qc.invalidateQueries({ queryKey: ["db", "table", table] });
      onChanged();
      notify.success(label, "done");
    } catch (e) {
      notify.error(`${label} failed`, String(e));
    } finally {
      useNotifyDismiss(id);
    }
  };

  return (
    <div className="space-y-2 rounded border border-neutral-800 bg-neutral-950/40 p-2 text-xs">
      <div className="font-medium text-neutral-300">Schema tools</div>
      <div className="flex flex-wrap items-end gap-2">
        <input
          value={col}
          onChange={(e) => setCol(e.target.value)}
          placeholder="new_column"
          className="w-32 rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
        />
        <select
          value={colType}
          onChange={(e) => setColType(e.target.value)}
          className="rounded border border-neutral-700 bg-neutral-900 px-1 py-1"
        >
          {["TEXT", "INTEGER", "REAL", "BOOLEAN", "BLOB"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button
          onClick={() => run("Add column", () => ipc.dbAddColumn(table, col.trim(), colType, true))}
          className="rounded bg-sky-600 px-2 py-1 hover:bg-sky-500"
        >
          Add column
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <input
          value={idxCols}
          onChange={(e) => setIdxCols(e.target.value)}
          placeholder="col1,col2"
          className="w-40 rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
        />
        <button
          onClick={() =>
            run("Add index", () =>
              ipc.dbAddIndex(table, `idx_${idxCols.replace(/,/g, "_")}`, idxCols.split(",").map((s) => s.trim()), false)
            )
          }
          className="rounded bg-sky-600 px-2 py-1 hover:bg-sky-500"
        >
          Add index
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <input
          value={refTable}
          onChange={(e) => setRefTable(e.target.value)}
          placeholder="ref_table"
          className="w-28 rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
        />
        <input
          value={refCol}
          onChange={(e) => setRefCol(e.target.value)}
          placeholder="ref_col"
          className="w-28 rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
        />
        <button
          onClick={() => run("Add foreign key", () => ipc.dbAddForeignKey(table, col.trim(), refTable.trim(), refCol.trim()))}
          className="flex items-center gap-1 rounded bg-amber-600 px-2 py-1 hover:bg-amber-500"
        >
          <KeyRound className="h-3 w-3" /> FK on {col || "?"}
        </button>
      </div>
    </div>
  );
}

function useNotifyDismiss(id: string) {
  import("@/stores/notifications").then((m) => setTimeout(() => m.useNotify.getState().dismiss(id), 600));
}
