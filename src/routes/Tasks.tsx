import { useMemo, useState } from "react";
import {
  CheckSquare,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModuleRecordForm } from "@/components/data/ModuleRecordForm";
import { notify } from "@/stores/notifications";
import type { FieldSchema } from "@/components/data/validation";

type Status = "todo" | "in_progress" | "done";
type Priority = "low" | "medium" | "high";

interface Task {
  id: string;
  title: string;
  priority: Priority;
  due: string;
  status: Status;
}

const COLUMNS: { id: Status; label: string }[] = [
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "done", label: "Done" },
];

const PRIORITY_COLORS: Record<Priority, string> = {
  low: "bg-neutral-500/20 text-neutral-300",
  medium: "bg-amber-500/20 text-amber-300",
  high: "bg-rose-500/20 text-rose-300",
};

const TASK_FIELDS: FieldSchema[] = [
  { name: "title", label: "Title", type: "text", nullable: false, placeholder: "Task title" },
  { name: "priority", label: "Priority", type: "select", nullable: false, options: [
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
  ] },
  { name: "due", label: "Due date", type: "date", nullable: true },
  { name: "status", label: "Status", type: "select", nullable: false, options: [
    { value: "todo", label: "To Do" },
    { value: "in_progress", label: "In Progress" },
    { value: "done", label: "Done" },
  ] },
];

let counter = 0;
const nextId = () => `t_${Date.now().toString(36)}_${counter++}`;

const SEED: Task[] = [
  { id: nextId(), title: "Draft Q3 roadmap", priority: "high", due: "", status: "todo" },
  { id: nextId(), title: "Review pull requests", priority: "medium", due: "", status: "in_progress" },
  { id: nextId(), title: "Ship onboarding flow", priority: "low", due: "", status: "done" },
];

export function Tasks() {
  const [rows, setRows] = useState<Task[]>(SEED);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [pendingRemove, setPendingRemove] = useState<Task | null>(null);

  const byStatus = useMemo(() => {
    const map: Record<Status, Task[]> = { todo: [], in_progress: [], done: [] };
    for (const t of rows) map[t.status].push(t);
    return map;
  }, [rows]);

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (t: Task) => {
    setEditing(t);
    setFormOpen(true);
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    try {
      const record = values as Omit<Task, "id">;
      if (editing) {
        setRows((r) =>
          r.map((t) => (t.id === editing.id ? { ...editing, ...record } : t)),
        );
        notify.success("Task updated", record.title);
      } else {
        setRows((r) => [{ id: nextId(), ...record }, ...r]);
        notify.success("Task added", record.title);
      }
      setFormOpen(false);
      setEditing(null);
    } catch (e) {
      notify.error("Could not save task", String(e));
      throw e;
    }
  };

  const removeTask = () => {
    if (pendingRemove) {
      setRows((r) => r.filter((t) => t.id !== pendingRemove.id));
      setPendingRemove(null);
    }
  };

  const resetTask = (t: Task) => {
    setRows((r) => r.map((x) => (x.id === t.id ? { ...x, status: "todo" } : x)));
  };

  const moveStatus = (t: Task, dir: -1 | 1) => {
    const order: Status[] = ["todo", "in_progress", "done"];
    const idx = order.indexOf(t.status);
    const next = order[Math.max(0, Math.min(order.length - 1, idx + dir))];
    setRows((r) => r.map((x) => (x.id === t.id ? { ...x, status: next } : x)));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        description="A simple kanban board. Add tasks, move them across columns, and track progress."
        icon={<CheckSquare className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{rows.length}</span> tasks
          </span>
        }
        actions={
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Add task
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const items = byStatus[col.id];
          return (
            <Card key={col.id} padding="sm" className="flex flex-col">
              <div className="mb-3 flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-[var(--text)]">{col.label}</h3>
                <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
                  {items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <EmptyState
                  icon={<CheckSquare className="h-6 w-6" />}
                  title={`No ${col.label.toLowerCase()} tasks`}
                />
              ) : (
                <div className="space-y-2">
                  {items.map((t) => (
                    <div
                      key={t.id}
                      className="group rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 transition hover:border-[var(--ring)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text)]">
                            {t.title}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${PRIORITY_COLORS[t.priority]}`}
                            >
                              {t.priority}
                            </span>
                            {t.due && (
                              <span className="text-[10px] text-[var(--text-muted)]">
                                due {t.due}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => moveStatus(t, -1)}
                            disabled={t.status === "todo"}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)] disabled:opacity-30"
                            title="Move left"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => moveStatus(t, 1)}
                            disabled={t.status === "done"}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)] disabled:opacity-30"
                            title="Move right"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEdit(t)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => resetTask(t)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                            title="Reset to To Do"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPendingRemove(t)}
                            className="rounded p-1 text-rose-400 hover:bg-rose-500/10"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <ModuleRecordForm
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        title={editing ? "Edit task" : "Add task"}
        fields={TASK_FIELDS}
        initial={editing ? { title: editing.title, priority: editing.priority, due: editing.due, status: editing.status } : undefined}
        onSubmit={handleSubmit}
        submitLabel={editing ? "Save changes" : "Add task"}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove task?"
        message={`Permanently remove "${pendingRemove?.title ?? ""}"?`}
        confirmLabel="Remove"
        onConfirm={removeTask}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}
