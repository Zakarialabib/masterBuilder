import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/bindings/internal";
import { notify } from "@/stores/notifications";
import type { ModelDef } from "@/bindings/internal";

/** List all saved models (Phase P). */
export function useModels() {
  return useQuery({
    queryKey: ["models", "list"],
    queryFn: () => ipc.modelList(),
  });
}

/** Fetch a single model definition by id. */
export function useModel(id: string) {
  return useQuery({
    queryKey: ["models", "get", id],
    queryFn: () => ipc.modelGet(id),
    enabled: !!id,
  });
}

/** Save a model definition (validate + persist). */
export function useSaveModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (def: ModelDef) => ipc.modelSave(def),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["models", "list"] });
      notify.success("Model saved", "Definition persisted.");
    },
    onError: (e: unknown) => notify.error("Save failed", String(e)),
  });
}

/** Generate the backing table for a model from its field defs. */
export function useEnsureModelTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, drop }: { id: string; drop?: boolean }) =>
      ipc.modelEnsureTable(id, drop),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["db", "tables"] });
      notify.success("Table built", "Model schema is now live.");
    },
    onError: (e: unknown) => notify.error("Build failed", String(e)),
  });
}

/** Delete a model definition. */
export function useDeleteModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ipc.modelDelete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["models", "list"] });
      notify.success("Model deleted", "Definition removed.");
    },
    onError: (e: unknown) => notify.error("Delete failed", String(e)),
  });
}
