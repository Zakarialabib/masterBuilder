import { useState, type ReactNode } from "react";
import { ChevronUp, ChevronDown, Trash2, Plus, Pencil } from "lucide-react";
import { EditableCell } from "./EditableCell";

export interface ColumnDef<T> {
  key: keyof T & string;
  header: string;
  /** Render a cell (default: text). Used for custom display + edit widget. */
  render?: (row: T) => ReactNode;
  /** Editable cell widget; returning a value commits an update. */
  edit?: (row: T, onCommit: (value: unknown) => void) => ReactNode;
  editable?: boolean;
  width?: string;
}

export interface DataTableProps<T extends { id?: number | string }> {
  columns: ColumnDef<T>[];
  rows: T[];
  rowKey?: (row: T) => string;
  loading?: boolean;
  onRowDelete?: (row: T) => void;
  onRowAdd?: () => void;
  /** Open a per-row edit affordance (e.g. a modal form). */
  onRowEdit?: (row: T) => void;
  onCellCommit?: (row: T, key: keyof T & string, value: unknown) => void;
  /** Show built-in edit/delete affordances per row. */
  actions?: boolean;
  emptyMessage?: string;
}

/**
 * Reusable, accessible data grid. Data-source agnostic: pass rows + commit
 * callbacks. Used by CrudBuilder/ModelBuilder to back dynamic models, and can
 * render any record type. Inline edit via column.edit; sorts client-side by
 * clicking a header. Theming via CSS vars so it adapts to the active theme.
 */
export function DataTable<T extends { id?: number | string }>({
  columns,
  rows,
  rowKey,
  loading,
  onRowDelete,
  onRowAdd,
  onRowEdit,
  onCellCommit,
  actions = true,
  emptyMessage = "No rows yet.",
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [editing, setEditing] = useState<{ id: string; key: string } | null>(null);

  const keyOf = (r: T) => rowKey?.(r) ?? String(r.id);

  const sorted = [...rows];
  if (sort) {
    sorted.sort((a, b) => {
      const av = a[sort.key as keyof T];
      const bv = b[sort.key as keyof T];
      if (av === bv) return 0;
      return (av! > bv! ? 1 : -1) * sort.dir;
    });
  }

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: 1 }));

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-[var(--text-muted)]">
            {columns.map((c) => (
              <th
                key={c.key}
                style={{ width: c.width }}
                className="cursor-pointer select-none px-3 py-2 font-medium hover:text-[var(--text)]"
                onClick={() => toggleSort(c.key)}
              >
                <span className="inline-flex items-center gap-1">
                  {c.header}
                  {sort?.key === c.key &&
                    (sort.dir === 1 ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                </span>
              </th>
            ))}
            {actions && <th className="px-3 py-2" />}
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={columns.length + 1} className="px-3 py-6 text-center text-[var(--text-muted)]">
                Loading…
              </td>
            </tr>
          )}
          {!loading && sorted.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1} className="px-3 py-6 text-center text-[var(--text-muted)]">
                {emptyMessage}
              </td>
            </tr>
          )}
          {!loading &&
            sorted.map((row) => {
              const rid = keyOf(row);
              return (
                <tr key={rid} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]">
                  {columns.map((c) => {
                    const isEditing = editing?.id === rid && editing?.key === c.key;
                    const isText = typeof row[c.key] === "string" || typeof row[c.key] === "number" || row[c.key] == null;
                    return (
                      <td key={c.key} className="px-3 py-2 align-middle">
                        {isEditing && c.edit ? (
                          c.edit(row, (value) => {
                            onCellCommit?.(row, c.key, value);
                            setEditing(null);
                          })
                        ) : c.editable && isText ? (
                          <EditableCell
                            value={row[c.key]}
                            type={typeof row[c.key] === "number" ? "number" : "text"}
                            onCommit={(v) => {
                              onCellCommit?.(row, c.key, v);
                              setEditing(null);
                            }}
                          />
                        ) : (
                          <span className="block w-full truncate text-left">
                            {c.render ? c.render(row) : String(row[c.key] ?? "")}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {actions && (
                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {onRowAdd && (
                          <button
                            onClick={onRowAdd}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                            title="Add row"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        )}
                        {onRowEdit && (
                          <button
                            onClick={() => onRowEdit(row)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                            title="Edit row"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {onRowDelete && (
                          <button
                            onClick={() => onRowDelete(row)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                            title="Delete row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}
