# Automation & Event Surface (Phase S)

Master is an event-driven platform. Any module (embedded or sidecar) can `emit`
an event; the shared `EventBus` fans every event out to **cross-cutting
handlers** — webhooks, automation rules, and an audit log — without a single
change to the emitting code. This document is the ground-up design of that
surface (Phase S from the roadmap).

> Scorecard relevance: this is **scorecard item #3 — "Event bus + Automation
> engine"**, the second of the three demo-winners (alongside Dynamic Models, P,
> and Convergence, CV). It is what turns a bag of modules into a *workflow*
> platform.

---

## 1. The bus is the backbone

One `EventBus` instance is owned by `ModuleRegistry` and shared, by `Arc`
clone, into:

- every `ModuleContext` (so modules can `emit` / `subscribe`),
- the `HostTransport` (so `ModuleRequest::Emit` publishes too),
- the automation engine (registered as a handler).

`EventBus` lives in the SDK (`crates/modules/src/module.rs`) so sidecars and
sibling apps reuse the exact same contract.

### Publish fan-out

```text
publish(name, payload)
   ├─ deliver to in-process EventReceiver subscribers (module-local)
   └─ fan out to registered EventHandler`s  (cross-cutting)
         ├─ AutomationEngine  (webhooks + rules + event_log)
         └─ (future) AuditLogHandler, ReplayHandler, ...
```

`EventBus::add_handler(Arc<dyn EventHandler>)` registers a cross-cutting
handler. Handlers run **after** in-process subscribers, in registration order,
and each is wrapped in `catch_unwind` so one panicking handler can't break the
publisher. The handler snapshot is taken under the subscriber lock, then the
lock is dropped, so a handler that re-enters the bus (e.g. an automation that
`emit`s a chained event) cannot deadlock.

```rust
pub trait EventHandler: Send + Sync {
    fn handle(&self, name: &str, payload: &serde_json::Value);
}
```

---

## 2. Outbound webhooks

A `WebhookEndpoint { id, event, url, secret, active }` persisted in
`webhook_endpoints`. On every event, the engine POSTs the event payload (JSON)
to each **active** endpoint whose `event` matches the event name.

- Auth: optional `secret` is sent as the `X-Webhook-Secret` header so the
  receiver can verify authenticity (HMAC is the integrator's responsibility; we
  forward the shared secret).
- Delivery is **non-blocking**: the POST is spawned on Tauri's async runtime
  (`tauri::async_runtime::spawn`) so the bus publisher never waits on the network.
- The underlying `reqwest` client inherits the 30s timeout (K9).

This is the "outbound webhooks" surface: point an event at Zapier, Make, a
Slack incoming hook, or another Master instance.

---

## 3. Automation rules (trigger → actions)

A `AutomationRule { id, name, trigger_event, active, actions[] }` persisted in
`automation_rules` (actions stored as JSON). When an event whose name equals
`trigger_event` fires, the engine runs the actions **in order**:

| Action | Meaning |
|--------|---------|
| `emit` | Publish another event (`name` + `payload`). Enables **event chaining / workflows** — rule B can be triggered by rule A's emit. |
| `webhook` | Call an arbitrary URL (same delivery path as §2). |
| `db_insert` | Insert a row into a (Model) table — event-driven persistence. |
| `module_request` | Dispatch a capability request to a module (e.g. enqueue a job, send mail) via the host transport. |

Example: `invoice.paid` → `[emit order.fulfilled, webhook https://ship.example,
db_insert ledger]`. That single rule wires three systems together from the UI.

### Why actions are typed, not free-form scripts

We deliberately chose a **closed, typed action set** over a scripting sandbox:

- no embedded runtime to vet/secure (no Lua/WASM eval in v1),
- each action maps to an existing, audited IPC path,
- the UI can render a form per action type instead of a code editor.

This matches the project's "capability bus" philosophy: modules/automation only
ever express *intent* through the same `ModuleRequest`/`ModuleResponse` contract
the modules use.

---

## 4. Event log (inspection + replay)

Every published event is appended to `event_log (id, name, payload, at)` —
a bounded ring the UI reads via `event_log(limit)`. This gives:

- a live **event feed** in the Automation page ("fire" a test event to see the
  whole pipeline light up),
- an **audit trail** of what fired when,
- the foundation for **replay** (Phase T/EX: re-publish historical events after
  a rule change).

---

## 5. Files

| Layer | File | Role |
|-------|------|------|
| SDK | `crates/modules/src/module.rs` | `EventHandler` trait; `EventBus::add_handler` + fan-out in `publish` |
| Host | `src-tauri/src/network/mod.rs` | `NetworkService::http_post` (outbound webhooks) |
| Host | `src-tauri/src/automation/mod.rs` | `AutomationEngine` (implements `EventHandler`): webhooks + rules + log |
| Host | `src-tauri/src/modules/mod.rs` | `bus()` / `host_transport()` accessors |
| Host | `src-tauri/src/lib.rs` | constructs `AutomationEngine`, `bus.add_handler(engine)`, `AppState.automation` |
| Host | `src-tauri/src/ipc/mod.rs` | `automation_rule_*`, `webhook_*`, `event_publish`, `event_log` |
| Frontend | `src/bindings/internal.ts` | `AutomationRule` / `WebhookEndpoint` / `EventLogEntry` + IPC wrappers + mock |
| Frontend | `src/hooks/useAutomation.ts` | React Query hooks for rules/webhooks/events/publish |
| Frontend | `src/routes/Automation.tsx` | Rules + webhooks + live event log UI |

---

## 6. Acceptance (scorecard #3)

- [x] Modules can emit events on a shared bus.
- [x] Outbound webhooks: event → HTTP POST with secret header, non-blocking.
- [x] Automation rules: trigger event → ordered actions (emit / webhook /
      db_insert / module_request), persisted, UI-managed.
- [x] Event log: inspectable + test-fire from the UI.
- [x] `cargo check`, `cargo test`, `tsc`, `vite build`, `lint` all green.

---

## 7. Forward (not in this phase)

- **Q (capability enforcement + manifest signing)** gates *who* may emit/subscribe
  and quarantines unsigned manifests — the natural security companion to S.
- **Replay** (re-publish `event_log` after a rule edit) — needs a cursor/offset.
- **Rate limiting / retry + dead-letter** for webhook delivery (Phase T/U).
- **Module-authored handlers**: a sidecar module could register its own
  `EventHandler` over the capability bus (today only the host attaches handlers).
