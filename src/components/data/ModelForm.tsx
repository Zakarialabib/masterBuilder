// src/components/data/ModelForm.tsx
//
// Reusable create/edit form auto-generated from a ModelDef's fields. Drives the
// "add row" / "edit row" surfaces of CrudBuilder + DatabaseStudio. Validation
// now uses the shared engine (validation.ts) so it matches the module-page
// forms exactly: required (non-nullable) fields must be filled, integer/real
// coerced, and errors render inline per-field.

import { useState } from "react";
import type { ModelDef, ModelField } from "@/bindings/internal";
import {
  coerceValue,
  modelFieldToSchema,
  validateFieldValue,
  type FieldSchema,
} from "./validation";
import { ValidatedField } from "./ValidatedField";

interface ModelFormProps {
  model: ModelDef;
  initial?: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => void;
  onCancel?: () => void;
  submitLabel?: string;
  isPending?: boolean;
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

export function ModelForm({
  model,
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Save",
  isPending = false,
}: ModelFormProps) {
  const fields: FieldSchema[] = model.fields.map(modelFieldToSchema);
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const v: Record<string, unknown> = {};
    for (const f of model.fields) v[f.name] = initial?.[f.name] ?? initialValue(f);
    return v;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (name: string, val: unknown) => {
    setValues((s) => ({ ...s, [name]: val }));
    setErrors((e) => {
      if (!(name in e)) return e;
      const next = { ...e };
      delete next[name];
      return next;
    });
  };

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    for (const f of fields) {
      const err = validateFieldValue(f, values[f.name]);
      if (err) found[f.name] = err;
    }
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setFormError("Please fix the highlighted fields.");
      return;
    }
    const out: Record<string, unknown> = {};
    for (const f of model.fields) out[f.name] = coerceValue(modelFieldToSchema(f), values[f.name]);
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
    <form onSubmit={handle} className="space-y-3" noValidate>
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
