import { useState } from "react";
import type { ModelDef, ModelField } from "@/bindings/internal";

interface ModelFormProps {
  model: ModelDef;
  initial?: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

function initialValue(f: ModelField): unknown {
  if (f.references) return "";
  switch (f.type) {
    case "integer":
    case "real":
      return f.nullable ? "" : 0;
    case "boolean":
      return false;
    default:
      return "";
  }
}

/**
 * Reusable create/edit form auto-generated from a ModelDef's fields. Drives the
 * "add row" / "edit row" surfaces of CrudBuilder + DatabaseStudio. Validation:
 * required (non-nullable) fields must be filled; integer/real coerced.
 */
export function ModelForm({ model, initial, onSubmit, onCancel, submitLabel = "Save" }: ModelFormProps) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const v: Record<string, unknown> = {};
    for (const f of model.fields) v[f.name] = initial?.[f.name] ?? initialValue(f);
    return v;
  });
  const [error, setError] = useState<string | null>(null);

  const set = (name: string, val: unknown) => setValues((s) => ({ ...s, [name]: val }));

  const handle = (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of model.fields) {
      const val = values[f.name];
      if (!f.nullable && (val === "" || val === null || val === undefined)) {
        setError(`${f.label || f.name} is required`);
        return;
      }
      if ((f.type === "integer" || f.type === "real") && val !== "" && val !== null && isNaN(Number(val))) {
        setError(`${f.label || f.name} must be a number`);
        return;
      }
    }
    const out: Record<string, unknown> = {};
    for (const f of model.fields) {
      let v = values[f.name];
      if (v === "") v = f.nullable ? null : v;
      if (f.type === "integer") v = v === "" || v === null ? null : Number(v);
      if (f.type === "real") v = v === "" || v === null ? null : Number(v);
      if (f.type === "boolean") v = Boolean(v);
      out[f.name] = v;
    }
    setError(null);
    onSubmit(out);
  };

  return (
    <form onSubmit={handle} className="space-y-3">
      {error && <div className="rounded bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</div>}
      {model.fields.map((f) => (
        <label key={f.name} className="block">
          <span className="mb-1 block text-xs text-[var(--text-muted)]">
            {f.label || f.name}
            {!f.nullable && <span className="text-red-400"> *</span>}
          </span>
          {f.type === "boolean" ? (
            <input
              type="checkbox"
              checked={Boolean(values[f.name])}
              onChange={(e) => set(f.name, e.target.checked)}
              className="accent-[var(--accent)]"
            />
          ) : f.references ? (
            <input
              value={String(values[f.name] ?? "")}
              onChange={(e) => set(f.name, e.target.value)}
              placeholder={`${f.references} id`}
              className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
            />
          ) : (
            <input
              type={f.type === "integer" || f.type === "real" ? "number" : "text"}
              value={values[f.name] === null ? "" : String(values[f.name])}
              onChange={(e) => set(f.name, e.target.value)}
              placeholder={f.placeholder ?? ""}
              className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
            />
          )}
        </label>
      ))}
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded px-3 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-2)]">
            Cancel
          </button>
        )}
        <button type="submit" className="rounded bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
