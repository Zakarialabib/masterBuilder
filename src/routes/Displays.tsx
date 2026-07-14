import { useState } from "react";
import {
  Monitor,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Wifi,
  WifiOff,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";

type DisplayStatus = "online" | "offline";

interface Display {
  id: string;
  name: string;
  location: string;
  resolution: string;
  status: DisplayStatus;
}

const EMPTY_FORM: Omit<Display, "id" | "status"> = {
  name: "",
  location: "",
  resolution: "1920x1080",
};

let counter = 0;
const nextId = () => `d_${Date.now().toString(36)}_${counter++}`;

const SEED: Display[] = [
  { id: nextId(), name: "Lobby Screen", location: "HQ Lobby", resolution: "1920x1080", status: "online" },
  { id: nextId(), name: "Cafe Display", location: "Cafe", resolution: "3840x2160", status: "offline" },
];

export function Displays() {
  const [rows, setRows] = useState<Display[]>(SEED);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Display | null>(null);
  const [form, setForm] = useState<Omit<Display, "id" | "status">>(EMPTY_FORM);
  const [formStatus, setFormStatus] = useState<DisplayStatus>("online");
  const [pendingRemove, setPendingRemove] = useState<Display | null>(null);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormStatus("online");
    setFormOpen(true);
  };

  const openEdit = (d: Display) => {
    setEditing(d);
    setForm({ name: d.name, location: d.location, resolution: d.resolution });
    setFormStatus(d.status);
    setFormOpen(true);
  };

  const submitForm = () => {
    if (!form.name.trim()) return;
    if (editing) {
      setRows((r) =>
        r.map((d) =>
          d.id === editing.id ? { ...editing, ...form, status: formStatus } : d,
        ),
      );
    } else {
      setRows((r) => [{ id: nextId(), ...form, status: formStatus }, ...r]);
    }
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const removeDisplay = () => {
    if (pendingRemove) {
      setRows((r) => r.filter((d) => d.id !== pendingRemove.id));
      setPendingRemove(null);
    }
  };

  const resetDisplay = (d: Display) => {
    setRows((r) =>
      r.map((x) => (x.id === d.id ? { ...x, status: "offline" } : x)),
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Displays"
        description="Register and manage digital signage displays. Track status, location and resolution."
        icon={<Monitor className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{rows.length}</span> displays
          </span>
        }
        actions={
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Add display
          </button>
        }
      />

      {rows.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon={<Monitor className="h-8 w-8" />}
            title="No displays — add your first display"
            description="Register a signage display to start scheduling content."
            action={
              <button
                onClick={openAdd}
                className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
              >
                <Plus className="h-4 w-4" /> Add display
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((d) => (
            <Card key={d.id} padding="md" className="hover:border-[var(--ring)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                      d.status === "online"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-neutral-500/15 text-neutral-300"
                    }`}
                  >
                    {d.status === "online" ? (
                      <Wifi className="h-4 w-4" />
                    ) : (
                      <WifiOff className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">{d.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">{d.location}</div>
                  </div>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                    d.status === "online"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-neutral-500/20 text-neutral-300"
                  }`}
                >
                  {d.status}
                </span>
              </div>

              <div className="mt-3 text-xs text-[var(--text-muted)]">
                Resolution: <span className="text-[var(--text)]">{d.resolution}</span>
              </div>

              <div className="mt-4 flex items-center justify-end gap-1">
                <button
                  onClick={() => openEdit(d)}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                  title="Edit"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => resetDisplay(d)}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                  title="Reset to offline"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setPendingRemove(d)}
                  className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                  title="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit display" : "Add display"}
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
              {editing ? "Save changes" : "Add display"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Name</span>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="Lobby Screen"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Location</span>
            <input
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="HQ Lobby"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Resolution</span>
              <input
                value={form.resolution}
                onChange={(e) => setForm((f) => ({ ...f, resolution: e.target.value }))}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
                placeholder="1920x1080"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Status</span>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as DisplayStatus)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              >
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </select>
            </label>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove display?"
        message={`Permanently remove "${pendingRemove?.name ?? ""}"?`}
        confirmLabel="Remove"
        onConfirm={removeDisplay}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}
