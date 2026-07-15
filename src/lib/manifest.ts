// src/lib/manifest.ts
//
// Canonical zod schema for a module manifest. The module builder validates the
// manifest it constructs against this schema BEFORE calling
// `ipc.moduleUpdateManifest` — so invalid manifests (bad id, missing name,
// malformed config_fields) are caught client-side with a clear message instead
// of round-tripping to Rust. This is the "schema validation" gate for the
// module manager (Laravel-inspired: validate before you persist).

import { z } from "zod";

export const configFieldSchema = z.object({
  key: z.string().min(1, "key is required"),
  label: z.string().min(1, "label is required"),
  type: z.enum(["string", "number", "boolean", "select", "secret"]),
  required: z.boolean().optional(),
  secret: z.boolean().optional(),
  hint: z.string().optional(),
  default: z.unknown().optional(),
  options: z
    .array(z.object({ value: z.string(), label: z.string() }))
    .optional(),
});

export const moduleManifestSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z][a-z0-9_]*$/, "id must be snake_case, e.g. my_module"),
  name: z.string().min(1, "name is required"),
  description: z.string().optional(),
  manifest_version: z.number().int().positive().optional(),
  version: z.string().optional(),
  classification: z.enum(["infrastructure", "optional", "app"]),
  capabilities: z.array(z.string()).default([]),
  always_active: z.boolean().optional(),
  mode: z.enum(["embedded", "sidecar", "standalone"]).optional(),
  depends_on: z.array(z.string()).optional(),
  config_fields: z.array(configFieldSchema).optional(),
  tables: z.array(z.string()).optional(),
  events: z.array(z.string()).optional(),
  component_library: z
    .array(
      z.object({
        name: z.string(),
        source: z.string(),
        path: z.string().optional(),
        kind: z.string().optional(),
      }),
    )
    .optional(),
});

export type ModuleManifestInput = z.input<typeof moduleManifestSchema>;
export type ModuleManifestOutput = z.output<typeof moduleManifestSchema>;

/** Flatten zod field errors into a single human-readable message. */
export function formatZodError(err: z.ZodError): string {
  return err.issues
    .map((e) => {
      const path = e.path.join(".");
      return path ? `${path}: ${e.message}` : e.message;
    })
    .join("; ");
}
