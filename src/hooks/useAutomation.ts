import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/bindings/internal";
import { notify } from "@/stores/notifications";
import type { AutomationRule, WebhookEndpoint } from "@/bindings/internal";

export function useAutomationRules() {
  return useQuery({
    queryKey: ["automation", "rules"],
    queryFn: () => ipc.automationRuleList(),
  });
}

export function useSaveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rule: AutomationRule) => ipc.automationRuleSave(rule),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation", "rules"] });
      notify.success("Rule saved", "Automation rule persisted.");
    },
    onError: (e: unknown) => notify.error("Save failed", String(e)),
  });
}

export function useDeleteRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ipc.automationRuleDelete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation", "rules"] });
      notify.success("Rule deleted", "Automation rule removed.");
    },
    onError: (e: unknown) => notify.error("Delete failed", String(e)),
  });
}

export function useWebhooks() {
  return useQuery({
    queryKey: ["automation", "webhooks"],
    queryFn: () => ipc.webhookList(),
  });
}

export function useSaveWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (w: WebhookEndpoint) => ipc.webhookSave(w),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation", "webhooks"] });
      notify.success("Webhook saved", "Endpoint persisted.");
    },
    onError: (e: unknown) => notify.error("Save failed", String(e)),
  });
}

export function useDeleteWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => ipc.webhookDelete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation", "webhooks"] });
      notify.success("Webhook deleted", "Endpoint removed.");
    },
    onError: (e: unknown) => notify.error("Delete failed", String(e)),
  });
}

export function useEventLog(limit = 100) {
  return useQuery({
    queryKey: ["automation", "events", limit],
    queryFn: () => ipc.eventLog(limit),
  });
}

export function usePublishEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, payload }: { name: string; payload: unknown }) =>
      ipc.eventPublish(name, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation", "events"] });
      notify.success("Event published", "Fired on the bus.");
    },
    onError: (e: unknown) => notify.error("Publish failed", String(e)),
  });
}
