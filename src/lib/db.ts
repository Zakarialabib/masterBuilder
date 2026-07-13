import { z } from "zod";

export const columnSchema = z.object({
  name: z.string(),
  type: z.enum(["TEXT", "INTEGER", "REAL", "BLOB", "BOOLEAN"]),
  nullable: z.boolean().default(true),
  primaryKey: z.boolean().default(false),
});
export type Column = z.infer<typeof columnSchema>;

export const tableSchema = z.object({
  name: z.string(),
  columns: z.array(columnSchema),
});
export type DataTable = z.infer<typeof tableSchema>;

export const sqlIdentifier = (s: string) => s.replace(/[^A-Za-z0-9_]/g, "_");
