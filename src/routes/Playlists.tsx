import { useState } from "react";
import {
  ListVideo,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Clock,
  Layers,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModuleRecordForm } from "@/components/data/ModuleRecordForm";
import { notify } from "@/stores/notifications";
import type { FieldSchema } from "@/components/data/validation";

interface PlaylistItem {
  id: string;
  name: string;
  duration: number; // seconds
}

interface Playlist {
  id: string;
  name: string;
  description: string;
  items: PlaylistItem[];
  status: "active" | "inactive";
}

const PLAYLIST_FIELDS: FieldSchema[] = [
  { name: "name", label: "Name", type: "text", nullable: false, placeholder: "Morning Routine" },
  { name: "description", label: "Description", type: "textarea", nullable: true, placeholder: "What is this playlist for?" },
  {
    name: "status",
    label: "Status",
    type: "select",
    nullable: false,
    options: [
      { value: "active", label: "Active" },
      { value: "inactive", label: "Inactive" },
    ],
  },
];

let counter = 0;
const nextId = () => `p_${Date.now().toString(36)}_${counter++}`;
const nextItemId = () => `pi_${Date.now().toString(36)}_${counter++}`;

const SEED: Playlist[] = [
  {
    id: nextId(),
    name: "Morning Routine",
    description: "Daily opening sequence",
    status: "active",
    items: [
      { id: nextItemId(), name: "Welcome slide", duration: 15 },
      { id: nextItemId(), name: "Menu board", duration: 45 },
    ],
  },
  {
    id: nextId(),
    name: "Evening Promos",
    description: "Happy hour promos",
    status: "inactive",
    items: [{ id: nextItemId(), name: "Happy hour reel", duration: 60 }],
  },
];

const fmtDuration = (secs: number) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${s}s`;
};

export function Playlists() {
  const [rows, setRows] = useState<Playlist[]>(SEED);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Playlist | null>(null);
  const [pendingRemove, setPendingRemove] = useState<Playlist | null>(null);

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (p: Playlist) => {
    setEditing(p);
    setFormOpen(true);
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    const record = values as Omit<Playlist, "id">;
    try {
      if (editing) {
        setRows((r) => r.map((p) => (p.id === editing.id ? { ...editing, ...record } : p)));
        notify.success("Playlist updated", record.name ?? "");
      } else {
        setRows((r) => [
          { id: nextId(), ...record, items: [] },
          ...r,
        ]);
        notify.success("Playlist added", record.name ?? "");
      }
      setFormOpen(false);
      setEditing(null);
    } catch (e) {
      notify.error("Could not save playlist", String(e));
      throw e;
    }
  };

  const removePlaylist = () => {
    if (pendingRemove) {
      setRows((r) => r.filter((p) => p.id !== pendingRemove.id));
      setPendingRemove(null);
    }
  };

  const resetPlaylist = (p: Playlist) => {
    setRows((r) =>
      r.map((x) => (x.id === p.id ? { ...x, items: [], status: "inactive" } : x)),
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Playlists"
        description="Build signage playlists. Add items, track duration, and toggle status."
        icon={<ListVideo className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{rows.length}</span> playlists
          </span>
        }
        actions={
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Add playlist
          </button>
        }
      />

      {rows.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon={<ListVideo className="h-8 w-8" />}
            title="Create your first playlist"
            description="Playlists group media items into a playback sequence."
            action={
              <button
                onClick={openAdd}
                className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
              >
                <Plus className="h-4 w-4" /> Add playlist
              </button>
            }
          />
        </Card>
      ) : (
        <Card padding="md">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 font-medium">Items</th>
                  <th className="px-3 py-2 font-medium">Duration</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const total = p.items.reduce((sum, it) => sum + it.duration, 0);
                  return (
                    <tr
                      key={p.id}
                      className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                    >
                      <td className="px-3 py-2 font-medium text-[var(--text)]">{p.name}</td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">{p.description || "—"}</td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3.5 w-3.5" />
                          {p.items.length}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {fmtDuration(total)}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                            p.status === "active"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-neutral-500/20 text-neutral-300"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEdit(p)}
                            className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => resetPlaylist(p)}
                            className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                            title="Reset (clear items)"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setPendingRemove(p)}
                            className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                            title="Remove"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ModuleRecordForm
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        title={editing ? "Edit playlist" : "Add playlist"}
        fields={PLAYLIST_FIELDS}
        initial={editing ? { name: editing.name, description: editing.description, status: editing.status } : undefined}
        onSubmit={handleSubmit}
        submitLabel={editing ? "Save changes" : "Add playlist"}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove playlist?"
        message={`Permanently remove "${pendingRemove?.name ?? ""}" and all its items?`}
        confirmLabel="Remove"
        onConfirm={removePlaylist}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}
