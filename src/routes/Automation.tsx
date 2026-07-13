import { Plus, Trash2, Webhook as WebhookIcon, Zap, ScrollText, Send } from "lucide-react";
import { useState } from "react";
import type {
  AutomationAction,
  AutomationRule,
  WebhookEndpoint,
} from "@/bindings/internal";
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Automation</h1>
        <p className="text-sm text-neutral-400">
          Phase S — the event surface. Any module that emits an event fans it out
          to <span className="text-violet-300">webhooks</span> and{" "}
          <span className="text-violet-300">automation rules</span>. A rule is{" "}
          <em>trigger event → ordered actions</em> (emit a chained event, call a
          webhook, insert a DB row, or dispatch a module request). Every event is
          logged for inspection/replay.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Rules */}
        <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-sky-400" />
            <h2 className="font-medium">Automation rules</h2>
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
              <li className="text-xs text-neutral-500">No rules yet.</li>
            )}
          </ul>
        </section>

        {/* Webhooks */}
        <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <WebhookIcon className="h-4 w-4 text-amber-400" />
            <h2 className="font-medium">Outbound webhooks</h2>
          </div>

          <div className="space-y-2 rounded bg-neutral-950/60 p-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="event name"
                value={wh.event}
                onChange={(e) => setWh({ ...wh, event: e.target.value })}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              />
              <input
                placeholder="https://hook.example.com"
                value={wh.url}
                onChange={(e) => setWh({ ...wh, url: e.target.value })}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              />
            </div>
            <input
              placeholder="secret (optional, sent as X-Webhook-Secret)"
              value={wh.secret ?? ""}
              onChange={(e) => setWh({ ...wh, secret: e.target.value || null })}
              className="w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
            />
            <button
              onClick={() => wh.event && wh.url && saveWh.mutate(wh)}
              disabled={!wh.event || !wh.url || saveWh.isPending}
              className="rounded bg-emerald-600 px-2 py-1 text-xs hover:bg-emerald-500 disabled:opacity-50"
            >
              Save webhook
            </button>
          </div>

          <ul className="space-y-1">
            {(webhooks.data ?? []).map((w: WebhookEndpoint) => (
              <li
                key={w.id}
                className="flex items-center gap-2 rounded bg-neutral-950/60 px-2 py-1 text-xs"
              >
                <span className={w.active ? "text-emerald-400" : "text-neutral-500"}>
                  {w.active ? "●" : "○"}
                </span>
                <span className="text-neutral-500">{w.event}</span>
                <span className="truncate text-neutral-400">{w.url}</span>
                <button
                  onClick={() => delWh.mutate(w.id)}
                  className="ml-auto text-neutral-500 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {(webhooks.data ?? []).length === 0 && (
              <li className="text-xs text-neutral-500">No webhooks yet.</li>
            )}
          </ul>
        </section>
      </div>

      {/* Event log */}
      <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-emerald-400" />
          <h2 className="font-medium">Event log</h2>
          <div className="ml-auto flex items-center gap-1">
            <input
              placeholder="event name"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              className="w-32 rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
            />
            <input
              placeholder='payload JSON'
              value={testPayload}
              onChange={(e) => setTestPayload(e.target.value)}
              className="w-40 rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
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
        </div>

        <div className="max-h-72 space-y-1 overflow-auto rounded bg-neutral-950/60 p-2 font-mono text-xs">
          {(events.data ?? []).map((e, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-neutral-600">{e[2]}</span>
              <span className="text-violet-300">{e[0]}</span>
              <span className="text-neutral-400">{JSON.stringify(e[1])}</span>
            </div>
          ))}
          {(events.data ?? []).length === 0 && (
            <div className="text-neutral-500">No events yet — fire one above.</div>
          )}
        </div>
      </section>
    </div>
  );
}
