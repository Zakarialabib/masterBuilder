import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";

const commands = [
  { label: "Go to Dashboard", to: "/" },
  { label: "Go to Modules", to: "/modules" },
  { label: "Open Database Studio", to: "/database" },
  { label: "Open Crud Builder", to: "/crud" },
  { label: "Open Block Editor", to: "/blocks" },
  { label: "View Logs", to: "/logs" },
  { label: "Open Settings", to: "/settings" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  if (typeof window !== "undefined") {
    (window as unknown as { togglePalette?: () => void }).togglePalette =
      () => setOpen((o) => !o);
  }

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-md bg-neutral-800/60 px-3 py-1.5 text-sm text-neutral-400 hover:text-white"
      >
        <Search size={16} /> <span>Search… (⌘K)</span>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-[480px] rounded-lg border border-neutral-700 bg-neutral-900 p-2 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Type a command…"
              className="w-full rounded-md bg-neutral-800 px-3 py-2 text-sm outline-none"
            />
            <ul className="mt-2 space-y-1">
              {filtered.map((c) => (
                <li key={c.to}>
                  <button
                    onClick={() => {
                      navigate(c.to);
                      setOpen(false);
                    }}
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-neutral-800"
                  >
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
