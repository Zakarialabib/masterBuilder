import { useEffect, useState } from "react";
import { NotebookPen, Plus, Save, Trash2 } from "lucide-react";
import { ipc } from "@/bindings/internal";
import { notify } from "@/stores/notifications";
import { emit } from "@/lib/bus";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";

interface NoteRow {
  id: number;
  body: string;
  created_at?: string;
  updated_at?: string;
}

/**
 * Notes — the UI for the real `notes` module. The `notes` manifest is installed
 * + `always_active`, so the `NotesModule` Rust impl provisions the `notes` table
 * (and seeds a welcome row) at boot. This route is the CRUD surface over it,
 * proving the manifest → module → table → UI path end to end.
 */
export function Notes() {
  const [rows, setRows] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<NoteRow | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    ipc
      .dbQuery({ table: "notes", order_by: "updated_at DESC" })
      .then((res) => {
        const out: NoteRow[] = (res.rows as Record<string, unknown>[]).map((r) => ({
          id: Number(r.id),
          body: String(r.body ?? ""),
          created_at: r.created_at ? String(r.created_at) : undefined,
          updated_at: r.updated_at ? String(r.updated_at) : undefined,
        }));
        setRows(out);
      })
      .catch((e) =>
        notify.error("Failed to load notes", String(e instanceof Error ? e.message : e)),
      )
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const startNew = () => {
    setEditing({ id: 0, body: "" });
    setDraft("");
  };

  const startEdit = (n: NoteRow) => {
    setEditing(n);
    setDraft(n.body);
  };

  const cancel = () => {
    setEditing(null);
    setDraft("");
  };

  const save = async () => {
    if (!draft.trim()) {
      notify.error("Empty note", "Write something first.");
      return;
    }
    setBusy(true);
    try {
      if (editing && editing.id !== 0) {
        await ipc.dbUpdate("notes", editing.id, {
          body: draft,
          updated_at: new Date().toISOString(),
        });
        emit("notes:updated", { id: editing.id });
        notify.success("Saved", "Note updated.");
      } else {
        const id = await ipc.dbInsert("notes", {
          body: draft,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        emit("notes:created", { id });
        notify.success("Saved", "Note added.");
      }
      cancel();
      load();
    } catch (e) {
      notify.error("Save failed", String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await ipc.dbDelete("notes", id);
      emit("notes:deleted", { id });
      notify.success("Deleted", "Note removed.");
      load();
    } catch (e) {
      notify.error("Delete failed", String(e instanceof Error ? e.message : e));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <PageHeader
        title="Notes"
        description="A real module: the `notes` table is provisioned by the NotesModule at boot. This is the live CRUD surface over it."
        icon={<NotebookPen className="h-5 w-5" />}
        meta={
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> New note
          </button>
        }
      />

      {editing && (
        <Card padding="md">
          <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
            {editing.id !== 0 ? "Edit note" : "New note"}
          </h3>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            placeholder="Write your note…"
            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          />
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={save}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> Save
            </button>
            <button
              type="button"
              onClick={cancel}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-muted)] transition hover:bg-[var(--surface-2)]"
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      <Card padding="md">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">
          Notes ({rows.length})
        </h3>
        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No notes yet. Click “New note”.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {rows.map((n) => (
              <div key={n.id} className="group flex items-start gap-3 py-3">
                <p className="flex-1 whitespace-pre-wrap text-sm text-[var(--text)]">
                  {n.body}
                </p>
                <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => startEdit(n)}
                    className="rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-muted)] transition hover:bg-[var(--surface-2)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(n.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-xs text-red-400 transition hover:bg-[var(--surface-2)]"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
