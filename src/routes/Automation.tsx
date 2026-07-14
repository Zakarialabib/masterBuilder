import { Plus, Trash2, Webhook as WebhookIcon, Zap, ScrollText, Send, Sparkles, Inbox, Boxes } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  AutomationAction,
  AutomationRule,
  ModuleDetail,
  WebhookEndpoint,
} from "@/bindings/internal";
import { ipc } from "@/bindings/internal";
import { notify } from "@/stores/notifications";
import {
  useAutomationRules,
  useSaveRule,
  useDeleteRule,
  useWebhooks,
  useSaveWebhook,
  useDeleteWebhook,
  useEventLog,
  usePublishEvent,
} from "@/hooks/useAutomation";
import { useModules } from "@/hooks";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";

function emptyRule(): AutomationRule {
  return {
    id: `rule_${Date.now()}`,
    name: "",
    trigger_event: "",
    active: true,
    actions: [],
  };
}

function emptyWebhook(): WebhookEndpoint {
  return {
    id: `wh_${Date.now()}`,
    event: "",
    url: "",
    secret: null,
    active: true,
  };
}

export function Automation() {
  const rules = useAutomationRules();
  const saveRule = useSaveRule();
  const delRule = useDeleteRule();
  const webhooks = useWebhooks();
  const saveWh = useSaveWebhook();
  const delWh = useDeleteWebhook();
  const events = useEventLog(150);
  const publish = usePublishEvent();

  const [rule, setRule] = useState<AutomationRule>(emptyRule());
  const [wh, setWh] = useState<WebhookEndpoint>(emptyWebhook());
  const [testName, setTestName] = useState("demo.event");
  const [testPayload, setTestPayload] = useState('{ "hello": "world" }');

  // Surface module-declared events (from manifests) as selectable rule triggers.
  const modules = useModules();
  const moduleEvents = useQuery({
    queryKey: ["module-event-triggers"],
    enabled: !!modules.data && modules.data.length > 0,
    queryFn: async (): Promise<{ module: string; name: string; events: string[] }[]> => {
      const list = modules.data ?? [];
      const details = await Promise.all(
        list.map((m) => ipc.moduleManifest(m.id).catch(() => null)),
      );
      return details
        .filter((d): d is ModuleDetail => !!d && Array.isArray(d.events) && d.events.length > 0)
        .map((d) => ({ module: d.id, name: d.name, events: d.events }));
    },
  });

  const setTrigger = (event: string) => setRule({ ...rule, trigger_event: event });

  const addAction = () =>
    setRule((r) => ({
      ...r,
      actions: [...r.actions, { type: "emit", name: "", payload: {} }],
    }));

  const updateAction = (i: number, patch: Partial<AutomationAction>) =>
    setRule((r) => ({
      ...r,
      actions: r.actions.map((a, j) =>
        j === i ? ({ ...a, ...patch } as AutomationAction) : a
      ),
    }));

  const removeAction = (i: number) =>
    setRule((r) => ({ ...r, actions: r.actions.filter((_, j) => j !== i) }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Automation"
        description="Phase S — the event surface. Any module that emits an event fans it out to webhooks and automation rules. Every event is logged for inspection/replay."
        icon={<Zap className="h-4 w-4" />}
        meta={
          <>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{rules.data?.length ?? 0}</span> rules
            </span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{webhooks.data?.length ?? 0}</span> webhooks
            </span>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Rules */}
        <Card padding="md">
          <div className="mb-3 flex items-center gap-2">
            <Zap className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Automation rules</h2>
            <span className="ml-auto text-xs text-[var(--text-muted)]">
              {rules.data?.length ?? 0} saved
            </span>
          </div>

          <div className="space-y-2 rounded bg-neutral-950/60 p-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="rule name"
                value={rule.name}
                onChange={(e) => setRule({ ...rule, name: e.target.value })}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              />
              <input
                placeholder="trigger event (e.g. invoice.paid)"
                value={rule.trigger_event}
                onChange={(e) => setRule({ ...rule, trigger_event: e.target.value })}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              />
            </div>

            {/* Module-declared events as trigger sources */}
            <div className="space-y-2 rounded border border-[var(--border)] bg-[var(--surface)] p-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <Boxes className="h-3.5 w-3.5 text-[var(--accent)]" /> Module events
                <span className="text-[var(--text-muted)]">
                  ({moduleEvents.data?.reduce((n, m) => n + m.events.length, 0) ?? 0})
                </span>
                <span className="ml-auto text-[var(--text-muted)]">
                  click to set as trigger
                </span>
              </div>
              {moduleEvents.isLoading ? (
                <p className="text-xs text-[var(--text-muted)]">Loading module events…</p>
              ) : moduleEvents.data && moduleEvents.data.length > 0 ? (
                <div className="space-y-2">
                  {moduleEvents.data.map((m) => (
                    <div key={m.module} className="space-y-1">
                      <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                        {m.name}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {m.events.map((ev) => (
                          <button
                            key={ev}
                            type="button"
                            title={`${m.name}: ${ev}`}
                            onClick={() => setTrigger(ev)}
                            className={`rounded-md border px-2 py-0.5 text-xs transition-colors ${
                              rule.trigger_event === ev
                                ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text)]"
                                : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                            }`}
                          >
                            {ev}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  No module-declared events. Install a module that emits events to use it as a trigger.
                </p>
              )}
            </div>

            {rule.actions.map((a, i) => (
              <div key={i} className="space-y-1 rounded bg-neutral-900/70 p-2">
                <div className="flex items-center gap-1">
                  <select
                    value={a.type}
                    onChange={(e) =>
                      updateAction(i, { type: e.target.value as AutomationAction["type"] })
                    }
                    className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                  >
                    <option value="emit">emit event</option>
                    <option value="webhook">call webhook</option>
                    <option value="db_insert">db insert</option>
                    <option value="module_request">module request</option>
                  </select>
                  <button
                    onClick={() => removeAction(i)}
                    className="ml-auto text-neutral-500 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {a.type === "emit" && (
                  <div className="flex gap-1">
                    <input
                      placeholder="event name"
                      value={a.type === "emit" ? a.name : ""}
                      onChange={(e) => updateAction(i, { name: e.target.value })}
                      className="w-1/2 rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                    />
                    <input
                      placeholder='payload JSON (e.g. {"x":1})'
                      defaultValue="{}"
                      onChange={(e) => {
                        try {
                          updateAction(i, { payload: JSON.parse(e.target.value) });
                        } catch {
                          /* keep typing */
                        }
                      }}
                      className="w-1/2 rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                    />
                  </div>
                )}
                {a.type === "webhook" && (
                  <input
                    placeholder="https://hook.example.com"
                    value={a.type === "webhook" ? a.url : ""}
                    onChange={(e) => updateAction(i, { url: e.target.value })}
                    className="w-full rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                  />
                )}
                {a.type === "db_insert" && (
                  <input
                    placeholder="table name"
                    value={a.type === "db_insert" ? a.table : ""}
                    onChange={(e) => updateAction(i, { table: e.target.value })}
                    className="w-full rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs"
                  />
                )}
              </div>
            ))}

            <div className="flex gap-2">
              <button
                onClick={addAction}
                className="flex items-center gap-1 rounded bg-violet-700/60 px-2 py-1 text-xs hover:bg-violet-600"
              >
                <Plus className="h-3 w-3" /> action
              </button>
              <button
                onClick={() => rule.name && rule.trigger_event && saveRule.mutate(rule)}
                disabled={!rule.name || !rule.trigger_event || saveRule.isPending}
                className="rounded bg-emerald-600 px-2 py-1 text-xs hover:bg-emerald-500 disabled:opacity-50"
              >
                Save rule
              </button>
            </div>
          </div>

          <ul className="space-y-1">
            {(rules.data ?? []).map((r: AutomationRule) => (
              <li
                key={r.id}
                className="flex items-center gap-2 rounded bg-neutral-950/60 px-2 py-1 text-xs"
              >
                <span className={r.active ? "text-emerald-400" : "text-neutral-500"}>
                  {r.active ? "●" : "○"}
                </span>
                <span className="font-medium">{r.name}</span>
                <span className="text-neutral-500">on {r.trigger_event}</span>
                <span className="text-neutral-600">· {r.actions.length} action(s)</span>
                <button
                  onClick={() => delRule.mutate(r.id)}
                  className="ml-auto text-neutral-500 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {(rules.data ?? []).length === 0 && (
              <li className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-4 text-center text-xs text-[var(--text-muted)]">
                <Zap className="h-5 w-5" />
                No rules yet. Define a trigger and an action above to start.
              </li>
            )}
          </ul>
        </Card>

        {/* Webhooks */}
        <Card padding="md">
          <div className="mb-3 flex items-center gap-2">
            <WebhookIcon className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Outbound webhooks</h2>
            <span className="ml-auto text-xs text-[var(--text-muted)]">
              {webhooks.data?.length ?? 0} saved
            </span>
          </div>

          <div className="space-y-2 rounded border border-[var(--border)] bg-[var(--bg)] p-2">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <input
                placeholder="event name (e.g. crm.deal_won)"
                value={wh.event}
                onChange={(e) => setWh({ ...wh, event: e.target.value })}
                className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
              />
              <input
                placeholder="https://hook.example.com"
                value={wh.url}
                onChange={(e) => setWh({ ...wh, url: e.target.value })}
                className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
              />
            </div>
            <input
              placeholder="secret (optional, sent as X-Webhook-Secret)"
              value={wh.secret ?? ""}
              onChange={(e) => setWh({ ...wh, secret: e.target.value || null })}
              className="w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
            />
            <button
              onClick={() => wh.event && wh.url && saveWh.mutate(wh)}
              disabled={!wh.event || !wh.url || saveWh.isPending}
              className="rounded bg-emerald-600 px-2 py-1 text-xs hover:bg-emerald-500 disabled:opacity-50"
            >
              Save webhook
            </button>
          </div>

          <ul className="mt-3 space-y-1">
            {(webhooks.data ?? []).map((w: WebhookEndpoint) => (
              <li
                key={w.id}
                className="flex items-center gap-2 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
              >
                <span className={w.active ? "text-emerald-400" : "text-neutral-500"}>
                  {w.active ? "●" : "○"}
                </span>
                <span className="text-[var(--text-muted)]">{w.event}</span>
                <span className="truncate text-[var(--text)]">{w.url}</span>
                <button
                  onClick={() => delWh.mutate(w.id)}
                  className="ml-auto text-[var(--text-muted)] hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {(webhooks.data ?? []).length === 0 && (
              <li className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-4 text-center text-xs text-[var(--text-muted)]">
                <WebhookIcon className="h-5 w-5" />
                No webhooks yet. Add one above to start receiving events externally.
              </li>
            )}
          </ul>
        </Card>
      </div>

      {/* Event log */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Event log</h2>
          <span className="ml-auto text-xs text-[var(--text-muted)]">
            last {events.data?.length ?? 0} events
          </span>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className="text-xs text-[var(--text-muted)]">Fire a test event:</span>
          <input
            placeholder="event name"
            value={testName}
            onChange={(e) => setTestName(e.target.value)}
            className="w-32 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
          />
          <input
            placeholder='payload JSON'
            value={testPayload}
            onChange={(e) => setTestPayload(e.target.value)}
            className="w-40 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
          />
          <button
            onClick={() => {
              try {
                publish.mutate({ name: testName, payload: JSON.parse(testPayload) });
              } catch {
                notify.error("Invalid JSON", "Payload is not valid JSON.");
              }
            }}
            className="flex items-center gap-1 rounded bg-sky-600 px-2 py-1 text-xs hover:bg-sky-500"
          >
            <Send className="h-3 w-3" /> Fire
          </button>
        </div>

        <div className="max-h-72 space-y-1 overflow-auto rounded border border-[var(--border)] bg-[var(--bg)] p-2 font-mono text-xs">
          {(events.data ?? []).map((e, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-[var(--text-muted)]">{e[2]}</span>
              <span className="text-violet-300">{e[0]}</span>
              <span className="truncate text-[var(--text)]">{JSON.stringify(e[1])}</span>
            </div>
          ))}
          {(events.data ?? []).length === 0 && (
            <div className="flex items-center gap-2 py-4 text-[var(--text-muted)]">
              <Inbox className="h-4 w-4" /> No events yet — fire one above to test the pipeline.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
