# Master — Documentation Index

Read in this order:

1. **[ARCHITECTURE.md](./ARCHITECTURE.md)** — workspace layout, boot sequence, core concerns, verification.
2. **[DEVELOPER-GUIDE.md](./DEVELOPER-GUIDE.md)** — how to build/extend Master; **for AI agents**. Command list, IPC contract, gotchas.
3. **[PLAN.md](./PLAN.md)** — broad builders roadmap (DatabaseBuilder / CrudBuilder / PageBuilder), module install UX.
4. **[AUTOMATION.md](./AUTOMATION.md)** — Phase S event surface: EventBus fan-out, outbound webhooks, automation rules, event log.
5. **[DECISIONS.md](./DECISIONS.md)** — stack decisions and where they override the older plan (incl. live-DB + notify rationale).
6. **[MODULE-CONTRACT.md](./MODULE-CONTRACT.md)** — module manifest schema, registry behavior, catalog.
7. **[COMPATIBILITY.md](./COMPATIBILITY.md)** — moving code between Simple-Signage / smeMaster / Master.
8. **[MONETIZATION.md](./MONETIZATION.md)** — entitlement model as optional modules.

## Reference specs (outside this folder)

- `/c/laragon/www/modularized.md` — the full SMEMaster modular architecture spec (predates Master; source of the module model).
- `sdk/signage-source-sdk/` — reusable authoring SDK for signage channel sources
  (see `docs/reference/` note below).
- smeMaster `docs/06-ROADMAP/10..13-monetization-*.md` — the monetization design Master adopts.

## Reference (archived)

- `docs/reference/` holds superseded planning docs when relocated.
