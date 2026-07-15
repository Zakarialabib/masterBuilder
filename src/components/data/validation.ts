// src/components/data/validation.ts
//
// Shared, schema-driven validation engine for every record form in Master
// (module pages + DB-backed CRUD). Validation is derived from a field schema
// that mirrors a table column: `nullable: false` => required, `type` => format
// coercion (number / email / boolean), plus optional length/range/pattern rules.
//
// This is the single source of truth so "all modules are nearly the same" — the
// Contacts form, the Tasks form, and the DB ModelForm all validate identically.

import type { ModelField } from "@/bindings/internal";

export type FieldType =
  | "text"
  | "email"
  | "number"
  | "boolean"
  | "select"
  | "date"
  | "textarea"
  // A list of objects, each described by `fields`. Powers nested structures
  // like invoice line items or a module's config_fields — "all modules nearly
  // the same" even when a record has repeated sub-records.
  | "repeatable";

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  /** RegExp source string, e.g. "^[A-Z]{2}-\\d+$" */
  pattern?: string;
  patternMessage?: string;
}

export interface FieldSchema {
  name: string;
  label: string;
  type: FieldType;
  /** When false the field is required (mirrors a NOT NULL column). */
  nullable: boolean;
  options?: FieldOption[];
  placeholder?: string;
  help?: string;
  validation?: FieldValidation;
  /** For `type: "repeatable"`: the schema of each item in the list. */
  fields?: FieldSchema[];
  /** For `type: "repeatable"`: min/max number of items. */
  min?: number;
  max?: number;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validate a single field value against its schema. Returns an error string or
 * null when valid. Empty + nullable is allowed; empty + required is the only
 * case that fails before type/format checks.
 */
export function validateFieldValue(field: FieldSchema, raw: unknown): string | null {
  const empty = raw === "" || raw === null || raw === undefined;

  if (field.type === "repeatable") {
    const items = Array.isArray(raw) ? raw : [];
    if (!field.nullable && items.length === 0) return `${field.label} needs at least one entry`;
    if (field.min !== undefined && items.length < field.min) {
      return `${field.label} needs at least ${field.min} entries`;
    }
    if (field.max !== undefined && items.length > field.max) {
      return `${field.label} can have at most ${field.max} entries`;
    }
    for (let i = 0; i < items.length; i++) {
      const subErrors = validateAll(field.fields ?? [], items[i] as Record<string, unknown>);
      const first = Object.values(subErrors)[0];
      if (first) return `Entry ${i + 1}: ${first}`;
    }
    return null;
  }

  if (empty) {
    return field.nullable ? null : `${field.label} is required`;
  }

  if (field.type === "number") {
    const n = Number(raw);
    if (Number.isNaN(n)) return `${field.label} must be a number`;
    if (field.validation?.min !== undefined && n < field.validation.min) {
      return `${field.label} must be at least ${field.validation.min}`;
    }
    if (field.validation?.max !== undefined && n > field.validation.max) {
      return `${field.label} must be at most ${field.validation.max}`;
    }
    return null;
  }

  if (field.type === "email") {
    if (!EMAIL_RE.test(String(raw))) return `${field.label} must be a valid email`;
  }

  const s = String(raw);
  if (field.validation?.minLength !== undefined && s.length < field.validation.minLength) {
    return `${field.label} must be at least ${field.validation.minLength} characters`;
  }
  if (field.validation?.maxLength !== undefined && s.length > field.validation.maxLength) {
    return `${field.label} must be at most ${field.validation.maxLength} characters`;
  }
  if (field.validation?.pattern) {
    try {
      if (!new RegExp(field.validation.pattern).test(s)) {
        return field.validation.patternMessage ?? `${field.label} is invalid`;
      }
    } catch {
      // A malformed pattern in a manifest should never block the form.
    }
  }
  return null;
}

/** Validate every field; returns a map of field name -> error (only failures). */
export function validateAll(
  fields: FieldSchema[],
  values: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const err = validateFieldValue(f, values[f.name]);
    if (err) errors[f.name] = err;
  }
  return errors;
}

/** Coerce a raw form value into its stored representation. */
export function coerceValue(field: FieldSchema, raw: unknown): unknown {
  if (field.type === "repeatable") {
    const items = Array.isArray(raw) ? raw : [];
    return items.map((it) => {
      const out: Record<string, unknown> = {};
      for (const sub of field.fields ?? []) {
        out[sub.name] = coerceValue(sub, (it as Record<string, unknown>)[sub.name]);
      }
      return out;
    });
  }
  if (field.type === "number") {
    if (raw === "" || raw === null || raw === undefined) return field.nullable ? null : 0;
    const n = Number(raw);
    return Number.isNaN(n) ? (field.nullable ? null : 0) : n;
  }
  if (field.type === "boolean") return Boolean(raw);
  if (raw === null || raw === undefined) return "";
  return String(raw);
}

/** Convert a DB ModelField (bindings) into the form FieldSchema used by forms. */
export function modelFieldToSchema(f: ModelField): FieldSchema {
  const type: FieldType =
    f.type === "integer" || f.type === "real"
      ? "number"
      : f.type === "boolean"
        ? "boolean"
        : "text";
  return {
    name: f.name,
    label: f.label || f.name,
    type,
    nullable: f.nullable ?? true,
    placeholder: f.placeholder ?? undefined,
  };
}
