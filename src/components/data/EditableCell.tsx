import { useEffect, useRef, useState } from "react";

interface EditableCellProps {
  value: unknown;
  type?: "text" | "number";
  placeholder?: string;
  onCommit: (value: unknown) => void;
  className?: string;
}

/**
 * Reusable inline-edit cell (input + Enter/Esc commit/cancel) — the pattern
 * both smeMaster and Simple-Signage flag as ad-hoc and recommend extracting.
 * Enter or blur commits; Escape cancels (restores original value).
 */
export function EditableCell({ value, type = "text", placeholder, onCommit, className }: EditableCellProps) {
  const initial = value === null || value === undefined ? "" : String(value);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const next = type === "number" ? (draft === "" ? null : Number(draft)) : draft;
    if (String(next) !== initial) onCommit(next);
  };

  const cancel = () => {
    setDraft(initial);
    setEditing(false);
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setDraft(initial);
          setEditing(true);
        }}
        className={`block w-full truncate text-left ${className ?? ""}`}
      >
        {initial || <span className="text-[var(--text-muted)]">{placeholder ?? "—"}</span>}
      </button>
    );
  }

  return (
    <input
      ref={ref}
      type={type}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        } else if (e.key === "Escape") {
          e.preventDefault();
          cancel();
        }
      }}
      className={`w-full rounded border border-[var(--accent)] bg-[var(--surface)] px-1.5 py-0.5 text-sm text-[var(--text)] outline-none ${className ?? ""}`}
    />
  );
}
