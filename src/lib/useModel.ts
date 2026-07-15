// src/lib/useModel.ts
//
// React bindings for `defineModel` (src/lib/model.ts). Gives a page reactive,
// validated CRUD over a table: `rows`/`loading`/`error` plus `create`/`update`/
// `remove` that re-fetch after each mutation. This is the "model + reactive
// data" half of the Laravel-inspired core, adapted to React instead of copied.

import { useCallback, useEffect, useMemo, useState } from "react";
import { defineModel, type ModelOptions } from "./model";
import type { FieldSchema } from "../components/data/validation";

export interface UseModelOptions extends ModelOptions {
  /** Load rows on mount. Default true. */
  autoLoad?: boolean;
  /** Client-side sort key (a column name). */
  orderBy?: string;
  /** Sort descending when `orderBy` is set. Default false. */
  desc?: boolean;
}

export interface UseModelResult<T extends Record<string, unknown>> {
  rows: T[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  create: (values: Record<string, unknown>) => Promise<number>;
  update: (id: number, values: Record<string, unknown>) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export function useModel<T extends Record<string, unknown> = Record<string, unknown>>(
  table: string,
  fields: FieldSchema[],
  options: UseModelOptions = {},
): UseModelResult<T> {
  // `fields` is expected to be a stable (module-level) constant, so the model
  // identity only changes when the table or event flag changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const model = useMemo(() => defineModel<T>(table, fields, options), [table, options.events]);

  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let data = await model.list();
      if (options.orderBy) {
        const key = options.orderBy;
        data = [...data].sort((a, b) => {
          const av = a[key] as number | string;
          const bv = b[key] as number | string;
          const cmp = av < bv ? -1 : av > bv ? 1 : 0;
          return options.desc ? -cmp : cmp;
        });
      }
      setRows(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [model, options.orderBy, options.desc]);

  const create = useCallback(
    async (values: Record<string, unknown>) => {
      const id = await model.create(values);
      await reload();
      return id;
    },
    [model, reload],
  );

  const update = useCallback(
    async (id: number, values: Record<string, unknown>) => {
      await model.update(id, values);
      await reload();
    },
    [model, reload],
  );

  const remove = useCallback(
    async (id: number) => {
      await model.remove(id);
      await reload();
    },
    [model, reload],
  );

  useEffect(() => {
    if (options.autoLoad !== false) void reload();
  }, [reload, options.autoLoad]);

  return { rows, loading, error, reload, create, update, remove };
}
