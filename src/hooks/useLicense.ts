import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/bindings/internal";
import { notify } from "@/stores/notifications";

export function useLicense() {
  return useQuery({
    queryKey: ["license", "status"],
    queryFn: () => ipc.licenseStatus(),
  });
}

export function useActivateLicense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (key: string) => {
      const id = notify.progress("Activating license", key);
      try {
        const s = await ipc.licenseActivate(key);
        qc.invalidateQueries({ queryKey: ["license", "status"] });
        notify.success("License activated", s.tier);
        return s;
      } catch (e) {
        notify.error("Activation failed", String(e));
        throw e;
      } finally {
        useDismiss(id);
      }
    },
  });
}

/// Single entitlement gate for the UI. Returns whether `feature` is granted.
export function useEntitlement(feature: string) {
  const lic = useLicense();
  return Boolean(lic.data && requiredTier(lic.data.tier) >= requiredTierFor(feature));
}

const TIER_RANK: Record<string, number> = { free: 0, basic: 1, pro: 2, enterpise: 3 };

function requiredTier(tier: string): number {
  return TIER_RANK[tier] ?? 0;
}

function requiredTierFor(feature: string): number {
  const pro = ["tools_ai", "rag", "deliverability", "vault"];
  const ent = ["enterprise_sso", "audit_log"];
  if (pro.includes(feature)) return 2;
  if (ent.includes(feature)) return 3;
  return 0;
}

function useDismiss(id: string) {
  setTimeout(() => {
    // local import avoids a top-level cycle with notifications store
    import("@/stores/notifications").then((m) => m.useNotify.getState().dismiss(id));
  }, 600);
}
