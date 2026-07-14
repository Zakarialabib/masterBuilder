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
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";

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

const EMPTY_FORM: Pick<Playlist, "name" | "description"> = {
  name: "",
  description: "",
};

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
  const [form, setForm] = useState<Pick<Playlist, "name" | "description">>(EMPTY_FORM);
  const [pendingRemove, setPendingRemove] = useState<Playlist | null>(null);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (p: Playlist) => {
    setEditing(p);
    setForm({ name: p.name, description: p.description });
    setFormOpen(true);
  };

  const submitForm = () => {
    if (!form.name.trim()) return;
    if (editing) {
      setRows((r) =>
        r.map((p) => (p.id === editing.id ? { ...editing, ...form } : p)),
      );
    } else {
      setRows((r) => [
        { id: nextId(), name: form.name, description: form.description, items: [], status: "inactive" },
        ...r,
      ]);
    }
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit playlist" : "Add playlist"}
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
              {editing ? "Save changes" : "Add playlist"}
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
              placeholder="Morning Routine"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Description</span>
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="What is this playlist for?"
            />
          </label>
        </div>
      </Modal>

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
