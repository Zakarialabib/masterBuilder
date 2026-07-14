import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";

const commands = [
  { label: "Go to Dashboard", to: "/" },
  { label: "Go to Modules", to: "/modules" },
  { label: "Open Database Studio", to: "/database" },
  { label: "Open Crud Builder", to: "/crud" },
  { label: "Open Model Builder", to: "/models" },
  { label: "Open Automation", to: "/automation" },
  { label: "Open Block Editor", to: "/blocks" },
  { label: "View Logs", to: "/logs" },
  { label: "Open Settings", to: "/settings" },
];

/**
 * Keyboard-first command palette (⌘K / Ctrl+K). Arrow keys move the highlight,
 * Enter navigates, Escape closes. The search box stays for pointer users.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  const clampedActive = Math.min(active, Math.max(0, filtered.length - 1));

  // global ⌘K / Ctrl+K toggle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // focus input + reset highlight when opened
  useEffect(() => {
    if (open) {
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const run = (to: string) => {
    navigate(to);
    setOpen(false);
    setQ("");
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const cmd = filtered[clampedActive];
      if (cmd) run(cmd.to);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text-muted)] transition-colors hover:border-[var(--ring)] hover:text-[var(--text)]"
      >
        <Search size={14} />
        <span className="hidden sm:inline">Search…</span>
        <kbd className="hidden md:inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
          ⌘K
        </kbd>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24"
          onClick={() => setOpen(false)}
        >
          <div
            className={`w-[480px] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] glass-surface p-2 shadow-xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onInputKey}
              placeholder={"Type a command…"}
              className="w-full rounded-md bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
            />
            <ul className="mt-2 space-y-1">
              {filtered.map((c, i) => (
                <li key={c.to}>
                  <button
                    onMouseEnter={() => setActive(i)}
                    onClick={() => run(c.to)}
                    className={`w-full rounded-md px-3 py-2 text-left text-sm transition-colors ${
                      i === clampedActive
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {c.label}
                  </button>
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="px-3 py-2 text-sm text-[var(--text-muted)]">No matching commands</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
