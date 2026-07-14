# Spec — Event surface + Automation engine (phase S)

> Copy this file to `docs/specs/NN-<component>.md` and fill every section.
> Every spec has four mandatory parts: **Overview**, **Status & checklist**,
> **Todo (next)**, and **Technical sheet**. Keep it grounded in code, not prose.

---

## 1. Overview

- **One-line purpose:** a shared in-process `EventBus` fans every module `emit` out to outbound webhooks and ordered `AutomationRule` actions, with a persisted event log — turning a bag of modules into a workflow platform.
- **Why it exists:** modules emit events but nothing consumed them; phase S (see `PLAN.md` phase row) adds the cross-cutting outbound/automation surface without changing a single `emit` site. Scorecard item #3.
- **Layer:** core (SDK `EventBus` + `EventHandler`) and host (`AutomationEngine`), surfaced by the builder UI.

## 2. Scope

**In scope**
- Outbound webhooks subscribing to the bus (`WebhookEndpoint`).
- `AutomationRule = trigger_event` → ordered `actions[]` (emit / webhook / db_insert / module_request).
- Event log + UI console (live feed + test-fire).

**Out of scope** (locked per `PLAN.md §5`)
- RBAC / workspace scoping of rules (phase T).
- Replay / dead-letter / rate-limit (phase T/U).
- Module-authored `EventHandler`s (only host attaches today).
- Ed25519 manifest signing + capability enforcement (phase Q).

## 3. Status & checklist

> Status: `done`. Phase S from `PLAN.md` (row: "Event surface + automation engine … done").

- [x] Shared `EventBus` + `EventHandler` trait, fan-out in `publish` — `crates/modules/src/module.rs:193` (trait), `:254` (`publish` snapshot-under-lock + `catch_unwind`)
- [x] `AutomationEngine` implements `EventHandler`: webhook dispatch + rule eval + log — `src-tauri/src/automation/mod.rs:249`
- [x] Typed actions `Emit/Webhook/DbInsert/ModuleRequest` run in order — `src-tauri/src/automation/mod.rs:34` (enum), `:217` (`run_action`)
- [x] Persisted `webhook_endpoints` / `automation_rules` / `event_log` (SQLite) — `src-tauri/src/automation/mod.rs:72`
- [x] IPC `automation_rule_*`, `webhook_*`, `event_publish`, `event_log` + frontend bindings — `src/bindings/internal.ts`
- [x] UI console: rules + webhooks + live log/fire — `src/routes/Automation.tsx`, `src/hooks/useAutomation.ts`

## 4. Architecture & contract

The `EventBus` is owned by `ModuleRegistry` and `Arc`-shared into every `ModuleContext` (modules `emit`/`subscribe`), the `HostTransport` (`ModuleRequest::Emit`), and the automation engine (`bus.add_handler`). `publish` delivers to in-process subscribers, then snapshots cross-cutting `handlers` and runs them under `catch_unwind` so one panicking handler can't break the publisher; the subscriber lock is dropped before handlers run so a chained `emit` can't deadlock (`crates/modules/src/module.rs:254`).

```rust
pub trait EventHandler: Send + Sync {
    fn handle(&self, name: &str, payload: &serde_json::Value);
}

// automation/mod.rs
pub struct AutomationRule {           // PascalCase
    pub id: String, pub name: String,
    pub trigger_event: String, pub active: bool,
    pub actions: Vec<AutomationAction>,  // ordered
}
pub enum AutomationAction {
    Emit { name: String, payload: serde_json::Value },
    Webhook { url: String, secret: Option<String> },
    DbInsert { table: String, values: HashMap<String, Value> },
    ModuleRequest { req: ModuleRequest },
}
```

`AutomationEngine::handle` (registered via `bus.add_handler(engine)` in `src-tauri/src/lib.rs`) logs the event, POSTs to each active endpoint matching `event` (non-blocking via `tauri::async_runtime::spawn`), then runs each active rule whose `trigger_event == name` — actions in order, so rule B can be triggered by rule A's `Emit`. Webhook delivery forwards an optional `secret` as the `X-Webhook-Secret` header (`automation/mod.rs:222`, `:259`).

## 5. Todo (next)

- [ ] **T1** — rule persistence + scoping by module / app-suite (phase T RBAC); done when a rule can be filtered by the active suite and a role gate.
- [ ] **V5** — visual rule builder inside the Setup Wizard (modules contribute `wizard_steps`); done when a rule can be authored from the wizard stepper, not only `Automation.tsx`.
- [ ] **NC-3** — add canonical `src/lib/events.ts` (`MasterEventMap`); done when every manifest `ModuleEvent.name` is asserted present in the registry (CI test).

## 6. Technical sheet

Single source of truth for identifiers. Mirror `docs/NAMING-CONVENTION.md`.

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Events | `domain.event` | `snake_case` segments, dotted (§5); declared in manifest `events[]` with `direction` |
| Event direction | `publishes`/`subscribes`/`both` | lowercase enum `EventDirection` |
| Rust types | `PascalCase` | `AutomationRule`, `AutomationAction`, `WebhookEndpoint`, `EventBus`, `EventHandler` |
| Rust fns | `snake_case` | `add_handler`, `publish`, `run_action`, `save_rule`, `list_webhooks` |
| Tables | `snake_case` plural | `webhook_endpoints`, `automation_rules`, `event_log` (host-owned) |
| IPC commands | `snake_case` | `automation_rule_list/save/delete`, `webhook_list/save/delete`, `event_publish`, `event_log` |
| IPC (module) | `snake_case` | `module_*` / `ModuleRequest::Emit` |
| Webhook auth | header | `secret` → `X-Webhook-Secret` (HMAC at integrator) |
| TS files | `PascalCase.tsx` | `Automation.tsx`; hook `useAutomation` |

## 7. References

- `docs/PLAN.md` (phase S row; phases T, Q, V5, NC-3)
- `docs/AUTOMATION.md` (full design narrative)
- `docs/NAMING-CONVENTION.md` (§5 events, NC-3 registry)
- SDK: `crates/modules/src/module.rs` (`EventBus`, `EventHandler`, `ModuleRequest::Emit`)
- Host: `src-tauri/src/automation/mod.rs` (`AutomationEngine`, persistence, `run_action`)
- Frontend: `src/routes/Automation.tsx`, `src/hooks/useAutomation.ts`, `src/bindings/internal.ts`
