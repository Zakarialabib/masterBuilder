// src/components/data/ValidatedField.tsx
//
// A single form control with inline validation feedback: a red border + helper
// message when the field has an error. Used by ValidatedForm + ModelForm so
// every record form shows errors "inside the input" (per the audit ask).

import type { FieldSchema } from "./validation";

interface ValidatedFieldProps {
  field: FieldSchema;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
  autoFocus?: boolean;
}

const baseInput =
  "w-full rounded-md border bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--ring)]";

export function ValidatedField({ field, value, error, onChange, autoFocus }: ValidatedFieldProps) {
  const border = error
    ? "border-rose-500 focus:border-rose-500"
    : "border-[var(--border)]";

  const control = (() => {
    switch (field.type) {
      case "boolean":
        return (
          <input
            type="checkbox"
            autoFocus={autoFocus}
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
            className="accent-[var(--accent)] h-4 w-4"
          />
        );

      case "select":
        return (
          <select
            autoFocus={autoFocus}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            className={`${baseInput} ${border}`}
          >
            <option value="">— select —</option>
            {(field.options ?? []).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );

      case "textarea":
        return (
          <textarea
            autoFocus={autoFocus}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            rows={3}
            className={`${baseInput} ${border} resize-y`}
          />
        );

      case "date":
        return (
          <input
            type="date"
            autoFocus={autoFocus}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            className={`${baseInput} ${border}`}
          />
        );

      case "number":
        return (
          <input
            type="number"
            autoFocus={autoFocus}
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className={`${baseInput} ${border}`}
          />
        );

      default:
        return (
          <input
            type={field.type === "email" ? "email" : "text"}
            autoFocus={autoFocus}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className={`${baseInput} ${border}`}
          />
        );
    }
  })();

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
        {field.label}
        {!field.nullable && <span className="text-rose-400"> *</span>}
      </span>
      {control}
      {field.help && !error && (
        <span className="mt-1 block text-[11px] text-[var(--text-muted)]">{field.help}</span>
      )}
      {error && <span className="mt-1 block text-[11px] text-rose-400">{error}</span>}
    </label>
  );
}
