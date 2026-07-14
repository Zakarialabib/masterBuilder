import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Table2, Save, X, Filter, ArrowUpDown, Table2 as TableIcon, Sparkles } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  useTables,
  useTable,
  useQueryRows,
  useInsertRow,
  useUpdateRow,
  useDeleteRow,
} from "@/hooks/useDatabase";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
/** Coerce a raw form string into the column's declared JSON type. */
function coerce(raw: string, type: string): unknown {
  if (type === "INTEGER" || type === "REAL") return raw === "" ? (type === "REAL" ? 0 : 0) : Number(raw);
  if (type === "BOOLEAN") return raw === "true";
  return raw;
}

function CellForm({
  table,
  columns,
  initial,
  onDone,
}: {
  table: string;
  columns: { name: string; type: string; pk: boolean }[];
  initial: Record<string, unknown> | null;
  onDone: () => void;
}) {
  const editable = columns.filter((c) => !c.pk || initial !== null);
  const [form, setForm] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    for (const c of editable) {
      const v = initial?.[c.name];
      o[c.name] = v == null ? "" : String(v);
    }
    return o;
  });

  const insert = useInsertRow();
  const update = useUpdateRow();

  const submit = async () => {
    const values: Record<string, unknown> = {};
    for (const c of editable) values[c.name] = coerce(form[c.name] ?? "", c.type);
    try {
      if (initial) {
        await update.mutateAsync({ table, id: Number(initial.id), values });
      } else {
        await insert.mutateAsync({ table, values });
      }
      onDone();
    } catch {
      /* toast already shown */
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-violet-500/40 bg-violet-500/5 p-3">
      <div className="flex flex-wrap gap-2">
        {editable.map((c) => (
          <label key={c.name} className="flex flex-col text-xs">
            <span className="opacity-60">
              {c.name} <span className="text-[10px] opacity-50">{c.type}</span>
            </span>
            {c.type === "BOOLEAN" ? (
              <select
                value={form[c.name] ?? "false"}
                onChange={(e) => setForm((f) => ({ ...f, [c.name]: e.target.value }))}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1"
              >
                <option value="false">false</option>
                <option value="true">true</option>
              </select>
            ) : (
              <input
                value={form[c.name] ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, [c.name]: e.target.value }))}
                className="w-36 rounded border border-neutral-700 bg-neutral-950 px-2 py-1"
              />
            )}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          onClick={submit}
          className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-500"
        >
          <Save className="h-3.5 w-3.5" /> {initial ? "Save" : "Add"}
        </button>
        <button
          onClick={onDone}
          className="flex items-center gap-1 rounded bg-neutral-700 px-3 py-1 text-xs hover:bg-neutral-600"
        >
          <X className="h-3.5 w-3.5" /> Cancel
        </button>
      </div>
    </div>
  );
}

export function CrudBuilder() {
  const tables = useTables();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTable = searchParams.get("table");
  const [selected, setSelected] = useState<string | null>(initialTable);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [adding, setAdding] = useState(false);
  const [filterCol, setFilterCol] = useState("");
  const [filterVal, setFilterVal] = useState("");
  const [orderBy, setOrderBy] = useState("");
  const [desc, setDesc] = useState(false);
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(0);
  const navigate = useNavigate();

  const offset = page * pageSize;
  const limit = pageSize;

  const info = useTable(selected);
  const filters = filterCol && filterVal
    ? [{ column: filterCol, op: "like", value: `%${filterVal}%` }]
    : undefined;
  const rows = useQueryRows(selected, {
    filters,
    order_by: orderBy || undefined,
    desc,
    limit,
    offset,
  });
  const del = useDeleteRow();

  const columns = useMemo(
    () => (info.data?.columns ?? []).map((c) => ({ name: c.name, type: c.type, pk: c.pk })) ?? [],
    [info.data]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Crud Builder"
        description="Generate a full CRUD UI from any table — filters, ordering, inline edit, all wired through a single typed surface."
        icon={<TableIcon className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{tables.data?.length ?? 0}</span> tables
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
        <Card padding="md">
          <div className="mb-2 text-sm font-semibold text-[var(--text)]">Tables</div>
          <div className="space-y-1">
            {tables.data?.map((t) => (
              <button
                key={t}
                onClick={() => {
                  setSelected(t);
                  setEditing(null);
                  setAdding(false);
                  setPage(0);
                  setSearchParams({ table: t }, { replace: true });
                }}
                className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm transition-colors ${
                  selected === t
                    ? "bg-[var(--accent-soft)] text-[var(--text)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                }`}
              >
                <Table2 className="h-3.5 w-3.5 opacity-60" /> {t}
              </button>
            ))}
            {(tables.data?.length ?? 0) === 0 && (
              <p className="px-2 py-3 text-xs text-[var(--text-muted)]">
                No tables yet — create one in the Database Studio.
              </p>
            )}
          </div>
        </Card>

        <Card padding="md">
          {!selected ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 py-12 text-center text-[var(--text-muted)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Sparkles className="h-6 w-6" />
              </div>
              <p className="text-sm">Pick a table to generate its CRUD UI automatically.</p>
              <button
                onClick={() => navigate("/database")}
                className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
              >
                Open Database Studio
              </button>
            </div>
          ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{selected}</h2>
              <button
                onClick={() => {
                  setAdding(true);
                  setEditing(null);
                }}
                className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-500"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950/40 px-2 py-2 text-xs">
              <Filter className="h-3.5 w-3.5 opacity-50" />
              <select
                value={filterCol}
                onChange={(e) => {
                  setFilterCol(e.target.value);
                  setPage(0);
                }}
                className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
              >
                <option value="">— filter column —</option>
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
              <input
                value={filterVal}
                onChange={(e) => {
                  setFilterVal(e.target.value);
                  setPage(0);
                }}
                placeholder="contains…"
                className="w-32 rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
              />
              <ArrowUpDown className="ml-2 h-3.5 w-3.5 opacity-50" />
              <select
                value={orderBy}
                onChange={(e) => {
                  setOrderBy(e.target.value);
                  setPage(0);
                }}
                className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
              >
                <option value="">— order by —</option>
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
              <button
                disabled={!orderBy}
                onClick={() => {
                  setDesc((d) => !d);
                  setPage(0);
                }}
                className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 hover:border-neutral-500 disabled:opacity-40"
              >
                {desc ? "↓ desc" : "↑ asc"}
              </button>
            </div>

            {adding && info.data && (
              <CellForm
                table={selected}
                columns={columns}
                initial={null}
                onDone={() => setAdding(false)}
              />
            )}
            {editing && info.data && (
              <CellForm
                table={selected}
                columns={columns}
                initial={editing}
                onDone={() => setEditing(null)}
              />
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase opacity-60">
                    {columns.map((c) => (
                      <th key={c.name} className="border-b border-neutral-800 px-2 py-1">
                        {c.name}
                      </th>
                    ))}
                    <th className="border-b border-neutral-800 px-2 py-1" />
                  </tr>
                </thead>
                <tbody>
                  {rows.data?.rows.map((row: Record<string, unknown>, i) => (
                    <tr key={i} className="hover:bg-neutral-800/40">
                      {columns.map((c) => (
                        <td key={c.name} className="border-b border-neutral-900 px-2 py-1">
                          {String(row[c.name] ?? "")}
                        </td>
                      ))}
                      <td className="space-x-1 border-b border-neutral-900 px-2 py-1 text-right">
                        <button
                          onClick={() => {
                            setEditing(row);
                            setAdding(false);
                          }}
                          className="text-sky-400"
                        >
                          <Pencil className="inline h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => del.mutateAsync({ table: selected, id: Number(row.id) })}
                          className="text-rose-400"
                        >
                          <Trash2 className="inline h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.data?.rows.length === 0 && (
                    <tr>
                      <td colSpan={99} className="px-2 py-6 text-center text-xs opacity-50">
                        No rows — add one above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-800 bg-neutral-950/40 px-2 py-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 hover:border-neutral-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Prev
                </button>
                <button
                  disabled={(rows.data?.rows.length ?? 0) < pageSize}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 hover:border-neutral-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next →
                </button>
              </div>

              <span className="text-[var(--text-muted)]">
                Page {page + 1} · showing {rows.data?.rows.length ?? 0} of{" "}
                {(rows.data?.rows.length ?? 0) >= limit ? "many" : (rows.data?.rows.length ?? 0)}
              </span>

              <label className="flex items-center gap-1 text-[var(--text-muted)]">
                rows
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
                >
                  {[10, 25, 50, 100].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          )}
        </Card>
      </div>
    </div>
  );
}
