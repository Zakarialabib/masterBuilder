// src/lib/model.ts
//
// defineModel — the "models / database" half of the Laravel-inspired core.
//
// A model binds a table name to a FieldSchema[] (the SAME schema the form
// engine uses), giving you validated CRUD over the existing dynamic DB layer
// (ipc.db*). Validation + coercion are reused from the form engine, so a
// model's rules are identical to its form's rules — one schema, many uses.
//
// Optional: when an event name like `${table}:created` is registered in
// MasterEventMap, the model broadcasts it via the bus after each write
// (Laravel-style model events, but opt-in and strict).

import { ipc } from "@/bindings/internal";
import type {
  ColumnDef,
  CreateTableRequest,
  QueryResult,
} from "@/bindings/internal";
import { coerceValue, validateAll, type FieldSchema } from "../components/data/validation";
import { emit } from "./bus";
import { isKnownEvent } from "./events";

export interface ModelOptions {
  /** Emit bus events (${table}:created/updated/deleted) when registered. Default true. */
  events?: boolean;
}

export interface Model<T extends Record<string, unknown> = Record<string, unknown>> {
  table: string;
  fields: FieldSchema[];
  ensureTable: () => Promise<void>;
  create: (values: Record<string, unknown>) => Promise<number>;
  update: (id: number, values: Record<string, unknown>) => Promise<number>;
  remove: (id: number) => Promise<number>;
  list: (limit?: number, offset?: number) => Promise<T[]>;
  find: (id: number) => Promise<T | null>;
}

const fieldToColumn = (f: FieldSchema): ColumnDef => ({
  name: f.name,
  type: f.type === "number" ? "REAL" : f.type === "boolean" ? "BOOLEAN" : "TEXT",
  nullable: f.nullable,
  primary_key: false,
  unique: false,
});

const coerceRecord = (
  fields: FieldSchema[],
  values: Record<string, unknown>,
): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const f of fields) out[f.name] = coerceValue(f, values[f.name]);
  return out;
};

/** Fields actually present in `values` — used for partial updates. */
const relevantFields = (
  fields: FieldSchema[],
  values: Record<string, unknown>,
): FieldSchema[] => fields.filter((f) => f.name in values);

export function defineModel<
  T extends Record<string, unknown> = Record<string, unknown>,
>(table: string, fields: FieldSchema[], options: ModelOptions = {}): Model<T> {
  const useEvents = options.events ?? true;
  const broadcast = (suffix: string, payload: unknown) => {
    const name = `${table}:${suffix}`;
    if (useEvents && isKnownEvent(name)) emit(name, payload);
  };

  const ensureTable = async (): Promise<void> => {
    const tables = await ipc.dbListTables();
    if (tables.includes(table)) return;
    const req: CreateTableRequest = {
      name: table,
      drop_if_exists: false,
      columns: [
        { name: "id", type: "INTEGER", nullable: false, primary_key: true, unique: true },
        ...fields.map(fieldToColumn),
      ],
    };
    await ipc.dbCreateTable(req);
  };

  const create = async (values: Record<string, unknown>): Promise<number> => {
    const errors = validateAll(fields, values);
    if (Object.keys(errors).length) {
      throw new Error(`Validation failed for "${table}": ${JSON.stringify(errors)}`);
    }
    await ensureTable();
    const id = await ipc.dbInsert(table, coerceRecord(fields, values));
    broadcast("created", { id, values });
    return id;
  };

  const update = async (
    id: number,
    values: Record<string, unknown>,
  ): Promise<number> => {
    const rel = relevantFields(fields, values);
    const errors = validateAll(rel, values);
    if (Object.keys(errors).length) {
      throw new Error(`Validation failed for "${table}": ${JSON.stringify(errors)}`);
    }
    const n = await ipc.dbUpdate(table, id, coerceRecord(rel, values));
    broadcast("updated", { id, values });
    return n;
  };

  const remove = async (id: number): Promise<number> => {
    const n = await ipc.dbDelete(table, id);
    broadcast("deleted", { id });
    return n;
  };

  const list = async (limit?: number, offset?: number): Promise<T[]> => {
    const res: QueryResult = await ipc.dbSelect(table, limit, offset);
    return res.rows as T[];
  };

  const find = async (id: number): Promise<T | null> => {
    const rows = await list();
    return (rows.find((r) => r.id === id) as T | undefined) ?? null;
  };

  return { table, fields, ensureTable, create, update, remove, list, find };
}
