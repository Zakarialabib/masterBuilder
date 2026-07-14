import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/bindings/internal";
import { notify, useNotify } from "@/stores/notifications";

const nx = () => useNotify.getState();

export function useTables() {
  return useQuery({ queryKey: ["db", "tables"], queryFn: () => ipc.dbListTables() });
}

export function useTable(name: string | null) {
  return useQuery({
    queryKey: ["db", "table", name],
    queryFn: () => ipc.dbDescribeTable(name as string),
    enabled: Boolean(name),
  });
}

export function useRows(name: string | null, limit = 50, offset = 0) {
  return useQuery({
    queryKey: ["db", "rows", name, limit, offset],
    queryFn: () => ipc.dbSelect(name as string, limit, offset),
    enabled: Boolean(name),
  });
}

/// Structured, injection-safe read with filters + ordering + pagination (phase M + V2).
export function useQueryRows(
  name: string | null,
  opts: {
    filters?: { column: string; op: string; value: unknown }[];
    order_by?: string;
    desc?: boolean;
    limit?: number;
    offset?: number;
  } = {}
) {
  return useQuery({
    queryKey: ["db", "query", name, JSON.stringify(opts)],
    queryFn: () =>
      ipc.dbQuery({
        table: name as string,
        filters: opts.filters,
        order_by: opts.order_by,
        desc: opts.desc,
        limit: opts.limit,
        offset: opts.offset,
      }),
    enabled: Boolean(name),
  });
}

type ColSpec = { name: string; type: string; nullable: boolean; primary_key: boolean; unique: boolean };

export function useCreateTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (req: { name: string; columns: ColSpec[]; drop_if_exists: boolean }) => {
      const id = notify.progress("Creating table", req.name);
      try {
        await ipc.dbCreateTable(req as never);
        qc.invalidateQueries({ queryKey: ["db", "tables"] });
        notify.success("Table created", req.name);
      } catch (e) {
        notify.error("Create failed", String(e));
        throw e;
      } finally {
        nx().update(id, { progress: 100 });
        setTimeout(() => nx().dismiss(id), 600);
      }
    },
  });
}

export function useDropTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const id = notify.progress("Dropping table", name);
      try {
        await ipc.dbDropTable(name);
        qc.invalidateQueries({ queryKey: ["db", "tables"] });
        qc.invalidateQueries({ queryKey: ["db", "table"] });
        notify.success("Table dropped", name);
      } catch (e) {
        notify.error("Drop failed", String(e));
        throw e;
      } finally {
        nx().update(id, { progress: 100 });
        setTimeout(() => nx().dismiss(id), 600);
      }
    },
  });
}

export function useInsertRow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { table: string; values: Record<string, unknown> }) => {
      const id = notify.progress("Inserting row", args.table);
      try {
        const newId = await ipc.dbInsert(args.table, args.values);
        qc.invalidateQueries({ queryKey: ["db", "rows", args.table] });
        qc.invalidateQueries({ queryKey: ["db", "table", args.table] });
        notify.success("Row inserted", `id ${newId}`);
      } catch (e) {
        notify.error("Insert failed", String(e));
        throw e;
      } finally {
        nx().update(id, { progress: 100 });
        setTimeout(() => nx().dismiss(id), 600);
      }
    },
  });
}

export function useDeleteRow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { table: string; id: number }) => {
      const id = notify.progress("Deleting row", args.table);
      try {
        await ipc.dbDelete(args.table, args.id);
        qc.invalidateQueries({ queryKey: ["db", "rows", args.table] });
        qc.invalidateQueries({ queryKey: ["db", "table", args.table] });
        notify.success("Row deleted");
      } catch (e) {
        notify.error("Delete failed", String(e));
        throw e;
      } finally {
        nx().update(id, { progress: 100 });
        setTimeout(() => nx().dismiss(id), 600);
      }
    },
  });
}

export function useUpdateRow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { table: string; id: number; values: Record<string, unknown> }) => {
      const id = notify.progress("Updating row", args.table);
      try {
        await ipc.dbUpdate(args.table, args.id, args.values);
        qc.invalidateQueries({ queryKey: ["db", "rows", args.table] });
        notify.success("Row updated");
      } catch (e) {
        notify.error("Update failed", String(e));
        throw e;
      } finally {
        nx().update(id, { progress: 100 });
        setTimeout(() => nx().dismiss(id), 600);
      }
    },
  });
}
