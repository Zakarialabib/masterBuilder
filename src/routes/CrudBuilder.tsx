import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Table2,
  Save,
  X,
  Filter,
  ArrowUpDown,
  Table2 as TableIcon,
  Sparkles,
  Search,
  Trash2,
  CheckSquare,
  Square,
  AlertTriangle,
  Database,
  Loader2,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useReducedMotion, AnimatePresence, motion } from "framer-motion";
import {
  useTables,
  useTable,
  useQueryRows,
  useInsertRow,
  useUpdateRow,
  useDeleteRow,
  useCreateTable,
  useDropTable,
} from "@/hooks/useDatabase";
import { ipc, type CreateTableRequest, type ColumnDef as BindingColumnDef } from "@/bindings/internal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import {
  PageTransition,
  StaggerGroup,
  StaggerItem,
  Skeleton,
} from "@/components/ui/PageTransition";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { notify, useNotify } from "@/stores/notifications";
import { useTheme } from "@/components/theme/ThemeProvider";

type RowType = Record<string, unknown> & { id?: string | number };

/** Coerce a raw form string into the column's declared JSON type. */
function coerce(raw: string, type: string): unknown {
  if (type === "INTEGER" || type === "REAL") return raw === "" ? 0 : Number(raw);
  if (type === "BOOLEAN") return raw === "true";
  return raw;
}

function CellForm({
  table,
  columns,
  initial,
  onDone,
  glassCls = "",
}: {
  table: string;
  columns: { name: string; type: string; pk: boolean }[];
  initial: Record<string, unknown> | null;
  onDone: () => void;
  glassCls?: string;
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
    <div className={`space-y-2 rounded-lg border border-violet-500/40 bg-violet-500/5 p-3${glassCls}`}>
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

/** Calm, layout-stable skeleton that mirrors the table grid while data loads. */
function TableSkeleton({ cols = 4, rows = 8 }: { cols?: number; rows?: number }) {
  return (
    <div
      className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      aria-busy="true"
      aria-hidden="true"
    >
      <div className="flex gap-3 border-b border-[var(--border)] px-3 py-3">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-4 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="flex gap-3 border-b border-[var(--border)] px-3 py-3 last:border-0"
        >
          {Array.from({ length: cols }).map((_, i) => (
            <Skeleton key={i} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

type NewColumnState = {
  name: string;
  type: string;
  nullable: boolean;
  primary_key: boolean;
  unique: boolean;
};

function CreateTableModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (name: string) => void;
}) {
  const [tableName, setTableName] = useState("");
  const [columns, setColumns] = useState<NewColumnState[]>([
    { name: "id", type: "INTEGER", nullable: false, primary_key: true, unique: true },
  ]);

  const snakeCase = /^[a-z][a-z0-9_]*$/;
  const tableNameValid = snakeCase.test(tableName);
  const columnsValid = columns.every((c) => c.name.trim().length > 0);
  const hasPk = columns.some((c) => c.primary_key);
  const valid = tableNameValid && columnsValid && hasPk;

  const create = useCreateTable();

  const reset = () => {
    setTableName("");
    setColumns([{ name: "id", type: "INTEGER", nullable: false, primary_key: true, unique: true }]);
  };

  const updateCol = (i: number, patch: Partial<NewColumnState>) =>
    setColumns((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));

  const removeCol = (i: number) =>
    setColumns((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev));

  const submit = async () => {
    if (!valid) return;
    const req: CreateTableRequest = {
      name: tableName,
      columns: columns.map((c) => ({
        name: c.name,
        type: c.type,
        nullable: c.nullable,
        primary_key: c.primary_key,
        unique: c.unique,
      })) as BindingColumnDef[],
      drop_if_exists: false,
    };
    try {
      await create.mutateAsync(req);
      notify.success("Table created", tableName);
      onCreated(tableName);
      reset();
      onClose();
    } catch (e) {
      notify.error("Could not create table", String(e));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New table">
      <div className="space-y-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="opacity-70">Table name</span>
          <input
            value={tableName}
            onChange={(e) => setTableName(e.target.value)}
            placeholder="customers"
            className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1"
          />
          <span className="text-[11px] opacity-50">snake_case, e.g. customers</span>
        </label>

        <div className="space-y-2">
          {columns.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950/40 p-2">
              <input
                value={c.name}
                onChange={(e) => updateCol(i, { name: e.target.value })}
                placeholder="column"
                className="w-32 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm"
              />
              <select
                value={c.type}
                onChange={(e) => updateCol(i, { type: e.target.value })}
                className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm"
              >
                {["INTEGER", "REAL", "TEXT", "BLOB", "BOOLEAN"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-xs opacity-80">
                <input
                  type="checkbox"
                  checked={c.nullable}
                  onChange={(e) => updateCol(i, { nullable: e.target.checked })}
                />
                nullable
              </label>
              <label className="flex items-center gap-1 text-xs opacity-80">
                <input
                  type="checkbox"
                  checked={c.primary_key}
                  onChange={(e) => updateCol(i, { primary_key: e.target.checked })}
                />
                pk
              </label>
              <label className="flex items-center gap-1 text-xs opacity-80">
                <input
                  type="checkbox"
                  checked={c.unique}
                  onChange={(e) => updateCol(i, { unique: e.target.checked })}
                />
                unique
              </label>
              <button
                disabled={columns.length <= 1}
                onClick={() => removeCol(i)}
                className="ml-auto rounded border border-red-700/50 p-1 text-red-400 hover:bg-red-700/20 disabled:opacity-30"
                title="Remove column"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button
            onClick={() =>
              setColumns((prev) => [
                ...prev,
                { name: "", type: "TEXT", nullable: true, primary_key: false, unique: false },
              ])
            }
            className="flex items-center gap-1 rounded border border-neutral-700 px-2 py-1 text-xs text-[var(--text-muted)] hover:border-neutral-500"
          >
            <Plus className="h-3.5 w-3.5" /> Add column
          </button>
        </div>

        {!tableNameValid && tableName.length > 0 && (
          <p className="text-xs text-red-400">Table name must be snake_case (e.g. customers).</p>
        )}
        {!columnsValid && (
          <p className="text-xs text-red-400">Every column needs a name.</p>
        )}
        {!hasPk && (
          <p className="text-xs text-red-400">At least one column must be a primary key.</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="rounded bg-neutral-700 px-3 py-1 text-xs hover:bg-neutral-600"
          >
            Cancel
          </button>
          <button
            disabled={!valid || create.isPending}
            onClick={submit}
            className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-500 disabled:opacity-50"
          >
            {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Create
          </button>
        </div>
      </div>
    </Modal>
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
  const reduce = useReducedMotion();

  // Glass-surface is opt-in: only paint the liquid-glass refraction when
  // data-surface="glass" (the --glass-* tokens live inside that selector;
  // under flat mode it would flatten a card border to transparent).
  const { surface } = useTheme();
  const glassCls = surface === "glass" ? " glass-surface" : "";

  // ---- Selection / bulk actions ----
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleSelect = useCallback((id: string, on: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  // ---- Table structure management ----
  const [createOpen, setCreateOpen] = useState(false);
  const [structOpen, setStructOpen] = useState(true);
  const [dropTableOpen, setDropTableOpen] = useState(false);
  const [dropCol, setDropCol] = useState<{ name: string } | null>(null);
  const [addColName, setAddColName] = useState("");
  const [addColType, setAddColType] = useState("TEXT");
  const [addColNullable, setAddColNullable] = useState(true);
  const [addingCol, setAddingCol] = useState(false);
  const dropTable = useDropTable();

  // ---- ⌘K / Ctrl+K inline table switcher (supersedes the global palette on this route) ----
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState("");
  const [switcherActive, setSwitcherActive] = useState(0);
  const switcherInputRef = useRef<HTMLInputElement>(null);

  const allTables = useMemo(() => tables.data ?? [], [tables.data]);
  const filteredTables = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    if (!q) return allTables;
    return allTables.filter((t) => t.toLowerCase().includes(q));
  }, [allTables, switcherQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        // Capture phase: take over ⌘K from the global CommandPalette while on this route.
        e.preventDefault();
        e.stopPropagation();
        setSwitcherOpen(true);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    if (switcherOpen) {
      setSwitcherActive(0);
      setSwitcherQuery("");
      requestAnimationFrame(() => switcherInputRef.current?.focus());
    }
  }, [switcherOpen]);

  const selectTable = useCallback(
    (t: string) => {
      setSelected(t);
      setEditing(null);
      setAdding(false);
      setPage(0);
      setSelectedIds(new Set());
      setSwitcherOpen(false);
      setSearchParams({ table: t }, { replace: true });
    },
    [setSearchParams]
  );

  // ---- Queries ----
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
  const update = useUpdateRow();

  const selectAllLoaded = useCallback(() => {
    const ids = (rows.data?.rows ?? []).map((r) => String(r.id));
    setSelectedIds(new Set(ids));
  }, [rows.data]);

  const onRowDelete = useCallback(
    (row: RowType) => {
      const id = String(row.id);
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      return del.mutateAsync({ table: selected as string, id: Number(row.id) });
    },
    [del, selected]
  );

  // ---- Bulk delete ----
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const doBulkDelete = useCallback(async () => {
    if (!selected) return;
    const ids = [...selectedIds];
    setBulkDeleting(true);
    const pid = notify.progress(`Deleting ${ids.length} rows`, selected);
    try {
      await Promise.all(
        ids.map((id) => del.mutateAsync({ table: selected, id: Number(id) }))
      );
      notify.success(`Deleted ${ids.length} rows`, selected);
      setSelectedIds(new Set());
    } catch (e) {
      notify.error("Bulk delete failed", String(e));
    } finally {
      useNotify.getState().dismiss(pid);
      setBulkDeleting(false);
      setConfirmBulk(false);
    }
  }, [del, selected, selectedIds]);

  const columnSpecs = useMemo(
    () =>
      (info.data?.columns ?? []).map((c) => ({
        name: c.name,
        type: c.type,
        pk: c.pk,
      })) ?? [],
    [info.data]
  );

  const rowKeyOf = (r: RowType) => String(r.id);

  const dataColumns = useMemo<ColumnDef<RowType>[]>(() => {
    const selectCol = {
      key: "__select" as unknown as keyof RowType,
      header: "",
      width: "40px",
      render: (row: RowType) => {
        const id = rowKeyOf(row);
        const checked = selectedIds.has(id);
        return (
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => toggleSelect(id, e.target.checked)}
            aria-label={`Select row ${id}`}
            className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
          />
        );
      },
    } as ColumnDef<RowType>;

    const cols = (info.data?.columns ?? []).map((c) => ({
      key: c.name,
      header: c.name,
      editable: !c.pk,
    })) as ColumnDef<RowType>[];

    return [selectCol, ...cols];
  }, [info.data, selectedIds, toggleSelect]);

  const colCount = Math.max(1, columnSpecs.length + 2); // + select + actions

  // Keep selection in sync if the table changes underneath us.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [selected]);

  return (
    <PageTransition>
      <div className="space-y-5">
        <PageHeader
          title="Crud Builder"
          description="Generate a full CRUD UI from any table — filters, ordering, inline edit, all wired through a single typed surface."
          icon={<TableIcon className="h-4 w-4" />}
          meta={
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">
                {tables.data?.length ?? 0}
              </span>{" "}
              tables
            </span>
          }
          actions={
            <button
              onClick={() => setSwitcherOpen(true)}
              className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text-muted)] transition-colors hover:border-[var(--ring)] hover:text-[var(--text)]"
              title="Switch table (⌘K / Ctrl+K)"
            >
              <Search size={14} />
              <span className="hidden sm:inline">Switch table</span>
              <kbd className="hidden md:inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                ⌘K
              </kbd>
            </button>
          }
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
          <Card padding="md" className={glassCls}>
            <div className="mb-2 text-sm font-semibold text-[var(--text)]">Tables</div>
            {tables.isLoading && !tables.data ? (
              <div className="space-y-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-full" />
                ))}
              </div>
            ) : (tables.data?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Database className="h-8 w-8" />}
                title="No tables yet"
                description="Create a table in the Database Studio to start editing rows here."
                action={
                  <button
                    onClick={() => navigate("/database")}
                    className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                  >
                    Open Database Studio
                  </button>
                }
              />
            ) : (
              <StaggerGroup>
                <div className="space-y-1">
                  {tables.data?.map((t) => (
                    <StaggerItem key={t}>
                      <button
                        onClick={() => selectTable(t)}
                        className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm transition-colors ${
                          selected === t
                            ? "bg-[var(--accent-soft)] text-[var(--text)]"
                            : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                        }`}
                      >
                        <Table2 className="h-3.5 w-3.5 opacity-60" /> {t}
                      </button>
                    </StaggerItem>
                  ))}
                </div>
              </StaggerGroup>
            )}
          </Card>

          <Card padding="md" className={glassCls}>
            {!selected ? (
              <EmptyState
                icon={<Sparkles className="h-8 w-8" />}
                title="Pick a table"
                description="Choose a table from the left to generate its CRUD UI automatically."
                action={
                  <button
                    onClick={() => setSwitcherOpen(true)}
                    className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                  >
                    Choose a table
                  </button>
                }
              />
            ) : info.isLoading && !info.data ? (
              <div className="space-y-3">
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-9 w-full" />
                <TableSkeleton cols={colCount} rows={6} />
              </div>
            ) : info.isError ? (
              <EmptyState
                icon={<AlertTriangle className="h-8 w-8 text-red-400" />}
                title="Couldn't load table"
                description="This table may have been dropped or is unavailable. Pick another one to continue."
                action={
                  <button
                    onClick={() => setSwitcherOpen(true)}
                    className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                  >
                    Choose a table
                  </button>
                }
              />
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-lg font-semibold">{selected}</h2>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCreateOpen(true)}
                      className="flex items-center gap-1 rounded bg-violet-600 px-3 py-1 text-xs hover:bg-violet-500"
                      title="Create a new table"
                    >
                      <Table2 className="h-3.5 w-3.5" /> New Table
                    </button>
                    <button
                      onClick={() => setSwitcherOpen(true)}
                      className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--ring)] hover:text-[var(--text)]"
                      title="Switch table (⌘K / Ctrl+K)"
                    >
                      <Search size={13} /> <span className="hidden sm:inline">Switch</span>
                    </button>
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
                </div>

                {/* ---- Table structure panel ---- */}
                <div className={`rounded-md border border-neutral-800 bg-neutral-950/40${glassCls}`}>
                  <button
                    onClick={() => setStructOpen((o) => !o)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm font-medium text-[var(--text)]"
                  >
                    <span className="flex items-center gap-2">
                      <Database className="h-4 w-4 opacity-60" /> Table structure
                    </span>
                    <span className="opacity-50">{structOpen ? "▾" : "▸"}</span>
                  </button>
                  {structOpen && (
                    <div className="space-y-3 border-t border-neutral-800 px-3 py-3">
                      <div className="space-y-1">
                        {(info.data?.columns ?? []).map((col) => (
                          <div
                            key={col.name}
                            className="flex items-center gap-2 rounded border border-neutral-800 bg-neutral-900/40 px-2 py-1.5 text-sm"
                          >
                            <span className="font-medium">{col.name}</span>
                            <span className="text-[11px] opacity-50">{col.type}</span>
                            {col.pk && (
                              <span className="rounded bg-amber-600/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                                PK
                              </span>
                            )}
                            {col.unique && (
                              <span className="rounded bg-sky-600/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                                unique
                              </span>
                            )}
                            <button
                              onClick={() => setDropCol({ name: col.name })}
                              className="ml-auto rounded border border-red-700/50 p-1 text-red-400 hover:bg-red-700/20"
                              title={`Drop column ${col.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {(info.data?.columns.length ?? 0) === 0 && (
                          <p className="text-xs text-[var(--text-muted)]">No columns.</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-end gap-2 rounded border border-neutral-800 bg-neutral-900/40 p-2">
                        <label className="flex flex-col gap-1 text-xs">
                          <span className="opacity-70">Add column</span>
                          <input
                            value={addColName}
                            onChange={(e) => setAddColName(e.target.value)}
                            placeholder="column"
                            className="w-32 rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
                          />
                        </label>
                        <select
                          value={addColType}
                          onChange={(e) => setAddColType(e.target.value)}
                          className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm"
                        >
                          {["INTEGER", "REAL", "TEXT", "BLOB", "BOOLEAN"].map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <label className="flex items-center gap-1 text-xs opacity-80">
                          <input
                            type="checkbox"
                            checked={addColNullable}
                            onChange={(e) => setAddColNullable(e.target.checked)}
                          />
                          nullable
                        </label>
                        <button
                          disabled={!addColName.trim() || addingCol}
                          onClick={async () => {
                            if (!selected || !addColName.trim()) return;
                            setAddingCol(true);
                            try {
                              await ipc.dbAddColumn(
                                selected,
                                addColName.trim(),
                                addColType,
                                addColNullable
                              );
                              notify.success("Column added", addColName.trim());
                              setAddColName("");
                              setAddColType("TEXT");
                              setAddColNullable(true);
                              info.refetch();
                            } catch (e) {
                              notify.error("Could not add column", String(e));
                            } finally {
                              setAddingCol(false);
                            }
                          }}
                          className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {addingCol ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                          Add column
                        </button>
                      </div>

                      <div className="flex justify-end border-t border-neutral-800 pt-3">
                        <button
                          onClick={() => setDropTableOpen(true)}
                          className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Drop table
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <AnimatePresence>
                  {selectedIds.size > 0 && (
                    <motion.div
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      transition={{ duration: reduce ? 0.15 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2${glassCls}`}
                    >
                      <div className="flex items-center gap-3 text-sm">
                        <span className="flex items-center gap-1.5 font-medium text-[var(--text)]">
                          <CheckSquare className="h-4 w-4 text-[var(--accent)]" />
                          {selectedIds.size} selected
                        </span>
                        <button
                          onClick={selectAllLoaded}
                          className="text-xs text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                        >
                          Select all on page
                        </button>
                        <button
                          onClick={clearSelection}
                          className="text-xs text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                      <button
                        onClick={() => setConfirmBulk(true)}
                        disabled={bulkDeleting}
                        className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50"
                      >
                        {bulkDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        Delete selected
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className={`flex flex-wrap items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950/40 px-2 py-2 text-xs${glassCls}`}>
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
                    {columnSpecs.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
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
                    {columnSpecs.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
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
                    columns={columnSpecs}
                    initial={null}
                    onDone={() => setAdding(false)}
                    glassCls={glassCls}
                  />
                )}
                {editing && info.data && (
                  <CellForm
                    table={selected}
                    columns={columnSpecs}
                    initial={editing}
                    onDone={() => setEditing(null)}
                    glassCls={glassCls}
                  />
                )}

                {rows.isLoading && !rows.data ? (
                  <TableSkeleton cols={colCount} rows={6} />
                ) : rows.isError ? (
                  <EmptyState
                    icon={<AlertTriangle className="h-8 w-8 text-red-400" />}
                    title="Couldn't load rows"
                    description="The query failed. Try adjusting the filter or order, or pick another table."
                    action={
                      <button
                        onClick={() => setSwitcherOpen(true)}
                        className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                      >
                        Choose a table
                      </button>
                    }
                  />
                ) : (rows.data?.rows.length ?? 0) === 0 ? (
                  <EmptyState
                    icon={<Square className="h-8 w-8" />}
                    title="No rows yet"
                    description={`${selected} is empty. Add the first row to get started.`}
                    action={
                      <button
                        onClick={() => {
                          setAdding(true);
                          setEditing(null);
                        }}
                        className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
                      >
                        <Plus className="h-4 w-4" /> Create first row
                      </button>
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <DataTable<RowType>
                      columns={dataColumns}
                      rows={
                        rows.data?.rows as RowType[] ?? []
                      }
                      rowKey={rowKeyOf}
                      actions
                      emptyMessage="No rows — add one above."
                      onCellCommit={(row, key, value) =>
                        update.mutateAsync({
                          table: selected,
                          id: Number(row.id),
                          values: { [key]: value },
                        })
                      }
                      onRowEdit={(row) => {
                        setEditing(row);
                        setAdding(false);
                      }}
                      onRowDelete={onRowDelete}
                      onRowAdd={() => {
                        setAdding(true);
                        setEditing(null);
                      }}
                    />
                  </div>
                )}

                <div className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-800 bg-neutral-950/40 px-2 py-2 text-xs${glassCls}`}>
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
                    {(rows.data?.rows.length ?? 0) >= limit
                      ? "many"
                      : (rows.data?.rows.length ?? 0)}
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
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ⌘K / Ctrl+K inline table switcher */}
      <AnimatePresence>
        {switcherOpen && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.12 : 0.18 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24"
            onClick={() => setSwitcherOpen(false)}
          >
            <div
              className={`w-[480px] overflow-hidden rounded-lg border border-neutral-700 bg-neutral-900 p-2 shadow-xl${glassCls}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2 border-b border-neutral-800 px-2 pb-2">
                <Search size={15} className="text-neutral-400" />
                <input
                  ref={switcherInputRef}
                  value={switcherQuery}
                  onChange={(e) => {
                    setSwitcherQuery(e.target.value);
                    setSwitcherActive(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSwitcherActive((a) => Math.min(a + 1, filteredTables.length - 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSwitcherActive((a) => Math.max(a - 1, 0));
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      const t = filteredTables[switcherActive];
                      if (t) selectTable(t);
                    } else if (e.key === "Escape") {
                      setSwitcherOpen(false);
                    }
                  }}
                  placeholder="Jump to a table…"
                  className="w-full bg-transparent px-1 py-2 text-sm outline-none placeholder:text-neutral-500"
                />
                <kbd className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400">
                  esc
                </kbd>
              </div>
              <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                {filteredTables.map((t, i) => (
                  <li key={t}>
                    <button
                      onMouseEnter={() => setSwitcherActive(i)}
                      onClick={() => selectTable(t)}
                      className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm ${
                        i === switcherActive
                          ? "bg-violet-600/80 text-white"
                          : "text-neutral-200 hover:bg-neutral-800"
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5 opacity-70" />
                      {t}
                      {selected === t && (
                        <span className="ml-auto text-[10px] uppercase tracking-wide opacity-70">
                          current
                        </span>
                      )}
                    </button>
                  </li>
                ))}
                {filteredTables.length === 0 && (
                  <li className="px-3 py-2 text-sm text-neutral-500">No matching table</li>
                )}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmBulk}
        title={`Delete ${selectedIds.size} row${selectedIds.size === 1 ? "" : "s"}?`}
        message={`This permanently removes the selected row${
          selectedIds.size === 1 ? "" : "s"
        } from "${selected}". This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={doBulkDelete}
        onCancel={() => setConfirmBulk(false)}
      />

      <CreateTableModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(t) => {
          tables.refetch();
          setSelected(t);
        }}
      />

      <ConfirmDialog
        open={dropCol !== null}
        title={`Drop column "${dropCol?.name}"?`}
        message={`This permanently removes the column "${dropCol?.name}" from "${selected}". Existing data in this column will be lost.`}
        confirmLabel="Drop column"
        onConfirm={async () => {
          if (!selected || !dropCol) return;
          try {
            await ipc.dbDropColumn(selected, dropCol.name);
            notify.success("Column dropped", dropCol.name);
            info.refetch();
          } catch (e) {
            notify.error("Could not drop column", String(e));
          } finally {
            setDropCol(null);
          }
        }}
        onCancel={() => setDropCol(null)}
      />

      <ConfirmDialog
        open={dropTableOpen}
        title={`Drop table "${selected}"?`}
        message={`This permanently removes the entire table "${selected}" and all of its rows. This action cannot be undone.`}
        confirmLabel="Drop table"
        onConfirm={async () => {
          if (!selected) return;
          try {
            await dropTable.mutateAsync(selected);
            notify.success("Table dropped", selected);
            tables.refetch();
            setSelected(null);
          } catch (e) {
            notify.error("Could not drop table", String(e));
          } finally {
            setDropTableOpen(false);
          }
        }}
        onCancel={() => setDropTableOpen(false)}
      />
    </PageTransition>
  );
}
