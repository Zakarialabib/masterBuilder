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
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";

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

const EMPTY_FORM: Omit<Task, "id" | "status"> = {
  title: "",
  priority: "medium",
  due: "",
};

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
  const [form, setForm] = useState<Omit<Task, "id" | "status">>(EMPTY_FORM);
  const [formStatus, setFormStatus] = useState<Status>("todo");
  const [pendingRemove, setPendingRemove] = useState<Task | null>(null);

  const byStatus = useMemo(() => {
    const map: Record<Status, Task[]> = { todo: [], in_progress: [], done: [] };
    for (const t of rows) map[t.status].push(t);
    return map;
  }, [rows]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormStatus("todo");
    setFormOpen(true);
  };

  const openEdit = (t: Task) => {
    setEditing(t);
    setForm({ title: t.title, priority: t.priority, due: t.due });
    setFormStatus(t.status);
    setFormOpen(true);
  };

  const submitForm = () => {
    if (!form.title.trim()) return;
    if (editing) {
      setRows((r) =>
        r.map((t) =>
          t.id === editing.id ? { ...editing, ...form, status: formStatus } : t,
        ),
      );
    } else {
      setRows((r) => [{ id: nextId(), ...form, status: formStatus }, ...r]);
    }
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit task" : "Add task"}
        footer={
          <>
            <button
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--text)] hover:opacity-90"
            >
              Cancel
            </button>
            <button
              onClick={submitForm}
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              {editing ? "Save changes" : "Add task"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Title</span>
            <input
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="Task title"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Priority</span>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm((f) => ({ ...f, priority: e.target.value as Priority }))
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Due date</span>
              <input
                type="date"
                value={form.due}
                onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Status</span>
            <select
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value as Status)}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
            >
              {COLUMNS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Modal>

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
