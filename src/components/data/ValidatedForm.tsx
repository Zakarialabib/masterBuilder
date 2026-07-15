// src/components/data/ValidatedForm.tsx
//
// Canonical schema-driven record form. Validation is derived from the field
// schema (required from `nullable`, format from `type`, plus optional
// length/range/pattern). Errors render inline per-field AND as a top banner on
// submit. The submit handler is wrapped in try/catch so a throwing onSubmit
// surfaces as a form-level error instead of an unhandled rejection.

import { useState } from "react";
import {
  coerceValue,
  validateAll,
  validateFieldValue,
  type FieldSchema,
} from "./validation";
import { ValidatedField } from "./ValidatedField";

interface ValidatedFormProps {
  fields: FieldSchema[];
  initial?: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  /** Disables the submit button while an async save is in flight. */
  isPending?: boolean;
  /** Optional banner shown above the fields (e.g. a server error). */
  banner?: string | null;
}

function initialValue(field: FieldSchema): unknown {
  switch (field.type) {
    case "boolean":
      return false;
    case "number":
      return field.nullable ? "" : 0;
    case "repeatable":
      return [];
    default:
      return "";
  }
}

export function ValidatedForm({
  fields,
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Save",
  isPending = false,
  banner,
}: ValidatedFormProps) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const v: Record<string, unknown> = {};
    for (const f of fields) v[f.name] = initial?.[f.name] ?? initialValue(f);
    return v;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(banner ?? null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (name: string, val: unknown) => {
    setValues((s) => ({ ...s, [name]: val }));
    // Clear a field's error as soon as the user edits it.
    setErrors((e) => {
      if (!(name in e)) return e;
      const next = { ...e };
      delete next[name];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateAll(fields, values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setFormError("Please fix the highlighted fields.");
      return;
    }
    const out: Record<string, unknown> = {};
    for (const f of fields) out[f.name] = coerceValue(f, values[f.name]);
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(out);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = isPending || submitting;

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      {formError && (
        <div
          role="alert"
          className="rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-sm text-rose-300"
        >
          {formError}
        </div>
      )}

      {fields.map((f) => (
        <ValidatedField
          key={f.name}
          field={f}
          value={values[f.name]}
          error={errors[f.name]}
          onChange={(v) => setField(f.name, v)}
        />
      ))}

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={disabled}
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--text)] hover:opacity-90 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={disabled}
          className="rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {disabled ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export { validateFieldValue };
