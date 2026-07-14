import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Search, X } from "lucide-react";
import { ipc } from "@/bindings/internal";

/**
 * Self-learning surface: reads the project's own knowledge base (docs/*.md)
 * at runtime via the docs_read IPC, so the app "learns" from its decisions and
 * plans. Searchable. Open with ⌘? / Ctrl? or the header book button.
 */
export function KnowledgeDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [docs, setDocs] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [body, setBody] = useState<string>("");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) return;
    ipc.docsList().then(setDocs).catch(() => setDocs([]));
  }, [open]);

  useEffect(() => {
    if (active) ipc.docsRead(active).then(setBody).catch(() => setBody(""));
  }, [active]);

  const filtered = useMemo(
    () => docs.filter((d) => d.toLowerCase().includes(q.toLowerCase())),
    [docs, q],
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed right-0 top-0 z-50 flex h-full w-[420px] flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] p-3">
            <div className="flex items-center gap-2 text-[var(--text)]">
              <BookOpen className="h-4 w-4" /> Knowledge
            </div>
            <button onClick={onClose} className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-3">
            <div className="flex items-center gap-2 rounded-md bg-[var(--surface-2)] px-2">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search docs…"
                className="w-full bg-transparent py-1.5 text-sm text-[var(--text)] outline-none"
              />
            </div>
          </div>
          <div className="flex min-h-0 flex-1">
            <ul className="w-1/2 overflow-auto border-r border-[var(--border)] p-2">
              {filtered.map((d) => (
                <li key={d}>
                  <button
                    onClick={() => setActive(d)}
                    className={`w-full truncate rounded px-2 py-1.5 text-left text-xs ${
                      active === d ? "bg-[var(--accent-soft)] text-[var(--text)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {d}
                  </button>
                </li>
              ))}
            </ul>
            <div className="w-1/2 overflow-auto p-3">
              <pre className="whitespace-pre-wrap text-xs text-[var(--text-muted)]">{body || "Select a doc."}</pre>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
