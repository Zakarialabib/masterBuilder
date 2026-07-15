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
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModuleRecordForm } from "@/components/data/ModuleRecordForm";
import { notify } from "@/stores/notifications";
import type { FieldSchema } from "@/components/data/validation";

type DisplayStatus = "online" | "offline";

interface Display {
  id: string;
  name: string;
  location: string;
  resolution: string;
  status: DisplayStatus;
}

const DISPLAY_FIELDS: FieldSchema[] = [
  { name: "name", label: "Name", type: "text", nullable: false, placeholder: "Lobby Screen" },
  { name: "location", label: "Location", type: "text", nullable: true, placeholder: "HQ Lobby" },
  { name: "resolution", label: "Resolution", type: "text", nullable: true, placeholder: "1920x1080" },
  {
    name: "status",
    label: "Status",
    type: "select",
    nullable: true,
    options: [
      { value: "online", label: "Online" },
      { value: "offline", label: "Offline" },
    ],
  },
];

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
  const [pendingRemove, setPendingRemove] = useState<Display | null>(null);

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (d: Display) => {
    setEditing(d);
    setFormOpen(true);
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    const record = values as Omit<Display, "id">;
    try {
      if (editing) {
        setRows((r) => r.map((d) => (d.id === editing.id ? { ...editing, ...record } : d)));
        notify.success("Display updated", record.name ?? "");
      } else {
        setRows((r) => [{ id: nextId(), ...record }, ...r]);
        notify.success("Display added", record.name ?? "");
      }
      setFormOpen(false);
      setEditing(null);
    } catch (e) {
      notify.error("Could not save display", String(e));
      throw e;
    }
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

      <ModuleRecordForm
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        title={editing ? "Edit display" : "Add display"}
        fields={DISPLAY_FIELDS}
        initial={editing ? { name: editing.name, location: editing.location, resolution: editing.resolution, status: editing.status } : undefined}
        onSubmit={handleSubmit}
        submitLabel={editing ? "Save changes" : "Add display"}
      />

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
