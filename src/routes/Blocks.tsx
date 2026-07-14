import { useEffect, useState } from "react";
import { Blocks as BlocksIcon, Plus, Save } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { BlockRecord } from "@/bindings/internal";
import { notify } from "@/stores/notifications";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";

/**
 * Phase H — block *storage* surface.
 *
 * The visual block editor lives in the user-owned `BlockEditor.tsx` (kept
 * untouched). This route is the persistence layer: it lists blocks from the
 * `blocks` table (via `block_list`) and saves new/edited blocks (via
 * `block_save`). The editor can call the same IPC to persist its composition.
 */
export function Blocks() {
  const [blocks, setBlocks] = useState<BlockRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("text");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    ipc
      .blockList(null)
      .then(setBlocks)
      .catch((e) => notify.error("Failed to load blocks", String(e instanceof Error ? e.message : e)))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const save = async () => {
    if (!title.trim()) {
      notify.error("Missing title", "Give the block a title.");
      return;
    }
    setBusy(true);
    const id = `blk_${Date.now().toString(36)}`;
    try {
      const saved = await ipc.blockSave(id, type, title, content, null, null, blocks.length);
      notify.success("Block saved", saved.title ?? id);
      setTitle("");
      setContent("");
      load();
    } catch (e) {
      notify.error("Save failed", String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <PageHeader
        title="Blocks"
        description="Persistent block storage (Phase H). Compose blocks in the block editor; they are saved here via block_save."
        icon={<BlocksIcon className="h-5 w-5" />}
      />

      <Card padding="md">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">New block</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          >
            <option value="text">text</option>
            <option value="heading">heading</option>
            <option value="image">image</option>
            <option value="component">component</option>
            <option value="row">row</option>
            <option value="divider">divider</option>
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="title"
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          />
        </div>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="content (markdown / json / html)"
          rows={3}
          className="mt-3 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
        />
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-4 w-4" /> Save block
        </button>
      </Card>

      <Card padding="md">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <Plus className="h-4 w-4" /> Saved blocks ({blocks.length})
        </h3>
        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : blocks.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No blocks yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {blocks.map((b) => (
              <div key={b.id} className="py-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--accent)]">
                    {b.block_type}
                  </span>
                  <span className="font-mono text-sm text-[var(--text)]">{b.title}</span>
                </div>
                {b.content && (
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">{b.content}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
