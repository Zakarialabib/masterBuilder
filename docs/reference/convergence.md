> ⚠️ STATUS: SUPERSEDED — DROPPED 2026-07-14, §51. Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis is dropped. Sibling repos are read-only reference material only. This document is retained for historical context.

# Convergence — Master as the shared kernel

This document is the strategy for the **CV (Convergence)** track defined in
[MODULAR-COMPARISON-AND-ROADMAP.md Part 3](./MODULAR-COMPARISON-AND-ROADMAP.md). It frames
Master as the product (a builder app). The old "convergent kernel both siblings boot against" thesis is dropped (DECISIONS §51):
lays out the moves + phase plan that get there.

> Sibling context:
>
> - `c:/laragon/www/smeMaster` — business suite (CRM / mail / invoicing / automation),
>   652 Rust IPC commands / 14 domain modules per its `docs/06-ROADMAP/09-master-plan.md`.
> - `c:/laragon/www/simple-signage` — digital signage (displays / playlists / cameras / vision),
>   VitePress docs + `modularized.md` + `sdk/signage-source-sdk`.
>   These sibling repos are now READ-ONLY reference material only (DECISIONS §51); do not port code from them.

---

## 1. Thesis: one core, two suites, one catalog

`Master` is **not a third app**. It is the product (a builder app), not a portable kernel. The
evidence that this is already real, not aspirational, lives in the code:

- **`module-manifests/` is the union catalog.** `crm.json` carries `feature_flags: ["enable_crm"]`
  - `tool_types: ["crm"]` + its own tables/events/config; `display.json` carries
    `feature_flags: ["enable_displays", …]` and _subscribes_ to `scheduler:activated`. Both sit next
    to 60+ other manifests — the full feature union of both apps, already encoded as JSON.
- **`AppConfig.active_suite` already exists.** Its switch (`signage | crm | blank`) is the single
  fork point the convergence needs; the runtime just does not honor it yet.

The award story writes itself: _one open-source Tauri core that ships both a business suite and a
signage suite — features are modules, not forks._

---

## 2. Four moves (CV1–CV5)

### Move 1 (CV1) — Extract the shared kernel

The "core essentials" are **duplicated** in both siblings:

- smeMaster: `src-tauri/commands/core.rs`, `db/`, `licensing/`, `events/`, `orchestrator/`.
- simple-signage: `src-tauri/src/{config,events,orchestrator,licensing,state,logging}.rs`.

Lift the convergent subset (db / auth / logging / config / network / queue / windows / events /
licensing / orchestrator / state) into Master's `src-tauri` + `crates/modules`. Neither sibling
should re-implement these (reference these patterns from sibling repos read-only — do not lift/copy code into Master, DECISIONS §51). Boot switch `active_suite` is wired here.

### Move 2 (CV1) — Make `active_suite` the only fork point

Boot the same binary; `AppConfig.active_suite` selects which **app-essentials** layer loads.
Business features are already gated by their `feature_flags` (`enable_crm`, `enable_displays`, …)
present in the manifests — **no new schema** is required. The flag is the gate; the suite is the
selection.

### Move 3 (CV2 / CV3) — Port features as real `Module`s (DROPPED §51)

Each sibling feature _could_ inspire a real `Module` against the Master trait (reference the sibling implementation read-only, per DECISIONS §51); the sibling code
may be consulted as a read-only pattern but must not be copied into Master (the UI consumes
Master's own stable IPC/Model contract):

- **CV2 — CRM pilot.** `crm.json` becomes a real `Module` reusing smeMaster's `commands/crm.rs` +
  `features/crm` as reference; it provisions `crm_contacts` / `crm_deals` through the bus
  (see [MODULE-SIGNING.md §4](./MODULE-SIGNING.md)).
- **CV3 — Display/Playlist pilot.** `display.json` (+ `playlist`) reusing simple-signage's
  `display` / `playlist`; reacts to `scheduler:activated` via the Master EventBus.

These were the planned port pilots — now dropped (DECISIONS §51).

### Move 4 — Treat manifests as the live catalog

The `feature_flags` / `tool_types` / `tables` / `events` / `config_fields` already in the JSONs
become the **live registry** the Modules page, CrudBuilder, EventBus, and entitlement engine all
read. Manifests are the source of truth, not decoration.

---

## 3. Suite map (the convergence catalog)

Master's 60+ manifests classify into the three tiers the convergence needs (from
[MODULAR-COMPARISON-AND-ROADMAP.md Part 3 §3.2](./MODULAR-COMPARISON-AND-ROADMAP.md)):

| Suite                              | Manifests (id)                                                                                                                                                                                                                                                                                                    | Source app     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| **Infrastructure** (shared kernel) | `db`, `database`, `logging`, `errors`, `error_reporter`, `config`, `state`, `bootstrap`, `orchestrator`, `system`, `network`, `queue`, `events`, `native_events`, `platform`, `device`, `android`, `mobile`, `window`, `tray`, `updater`, `update_tracker`, `background`, `auto_launch`, `data_cache`, `commands` | both           |
| **Business** (smeMaster)           | `crm`, `contacts`, `campaigns`, `calendar`, `tasks`, `invoicing`, `accounting`, `pos`, `composer`, `imap`, `smtp`, `jmap`, `microsoft_graph`, `pgp`, `deliverability`, `dns`, `vault`, `workflows`                                                                                                                | smeMaster      |
| **Signage** (Simple-Signage)       | `display`, `playlist`, `media`, `camera`, `channel`, `vision`, `autonomous`, `scheduler`\*                                                                                                                                                                                                                        | Simple-Signage |
| **Cross-app** (either suite)       | `ai`, `ai_gateway`, `ai_local`, `oauth`, `licensing`, `compliance`, `security`, `notifications`, `pairing`, `sync_engine`, `export`, `assets`, `hardware`                                                                                                                                                         | both           |

\* `scheduler` is listed under Signage but is genuinely cross-app (both siblings ship a
scheduler). `erp` / `company` exist as _features_ in smeMaster but not yet as Master manifests —
add them during the business port wave (CV5).

---

## 4. Convergence phase table (CV1–CV5 + EX1–EX6)

The K–U technical phases remain the backbone. The CV track turns Master from a skeleton into the
kernel both apps run on; the EX track adopts the OSS "award hygiene" the siblings already have
(docs, i18n, tests, CI, security, a11y, governance). From
[MODULAR-COMPARISON-AND-ROADMAP.md Part 3 §3.4](./MODULAR-COMPARISON-AND-ROADMAP.md):

| Phase   | Track                     | Deliverable                                                                                                                                                                                                                                                                                                                                                         | Depends on                |
| ------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| **CV1** | Convergence (DROPPED §51) | Shared-kernel extraction: lift the duplicated core-essentials from both siblings into Master; `active_suite` boot switch wired                                                                                                                                                                                                                                      | K (bundle-correct paths)  |
| **CV2** | Convergence (DROPPED §51) | **Pilot business module — CRM**: reference smeMaster's `commands/crm.rs` + `features/crm` as read-only pattern; tables/events/config flow through Master                                                                                                                                                                                                            | L (trait + EventBus)      |
| **CV3** | Convergence (DROPPED §51) | **Pilot signage module — Display/Playlist**: reference simple-signage's `display`/`playlist` as read-only pattern; reacts to `scheduler:activated` via Master EventBus                                                                                                                                                                                              | L                         |
| **CV4** | Convergence               | App-suite selection + `feature_flags` gating: same binary serves `crm` and `signage` suites; Modules page filters by suite                                                                                                                                                                                                                                          | CV1–CV3                   |
| **CV5** | Convergence (DROPPED §51) | **Full port wave** (dependency-ordered): Business (`contacts→campaigns→calendar→tasks→invoicing→accounting→pos→mail{imap,smtp,pgp,jmap,ms_graph}→deliverability→vault→workflows→automation→ai/rag→compliance→oauth→pairing→sync_engine`, + add `erp`/`company`); Signage (`media→camera→channel→hardware→vision→ai_local/gateway→autonomous→scheduler→export→sync`) | CV4, M (structured query) |
| **EX1** | Excellence                | Docs site: adopt simple-signage's VitePress structure; consolidate the `docs/*.md` into a navigable handbook + a **module-authoring guide**                                                                                                                                                                                                                         | —                         |
| **EX2** | Excellence                | i18n pipeline: adopt smeMaster's locale set (ar/en/fr/it/ja) + module-manifests ship translations (closes Phase T i18n gap)                                                                                                                                                                                                                                         | —                         |
| **EX3** | Excellence                | Tests + CI: adopt both siblings' vitest + playwright + `release-please` + CI workflows into Master                                                                                                                                                                                                                                                                  | —                         |
| **EX4** | Excellence                | Security posture: adopt SECURITY.md + SECURITY-AUDIT + signing (closes Phase Q trust gap)                                                                                                                                                                                                                                                                           | Q                         |
| **EX5** | Excellence                | Accessibility: adopt simple-signage's `accessibility.ts` / `useAccessibility` primitives                                                                                                                                                                                                                                                                            | —                         |
| **EX6** | Excellence                | Governance/license: CODEOWNERS, CONTRIBUTING, AGENTS.md, clear LICENSE, ADOPTERS list                                                                                                                                                                                                                                                                               | —                         |

**Why CV before more features:** until CV1–CV3 land, Master is a skeleton and the siblings stay
forked. Run **K and CV1 in parallel** — K makes paths bundle-correct, CV1 moves shared code in;
they meet at the boot switch. As soon as L lands, run CV2 (CRM) and CV3 (Display) as the pilot
ports. Stand up EX1 (docs) + EX3 (tests/CI) early — they are cheap (adopt, don't build) and make
the project _look_ award-ready before the deeper phases land.

---

## 5. Award scorecard reminder

From the Part 3 §3.5 scorecard, the **three demo-winners to prioritize** are:

1. **#2 Dynamic Models (P)** — define a business object once; get table + CRUD + API + perms.
2. **#3 Event bus + Automation (S)** — wire an automation that fires on the object's event.
3. **#14 Convergence (CV)** — the same open-source core also drives signage.

Together they let a user _define a CRM object, wire an automation that fires on its event, and
watch it run_ — in a desktop app whose same core also powers digital signage. That combination
is what separates "a modular app" from "an award-winning open-source business modular platform."
Master's job is to be the builder app and reference sibling patterns read-only — not to rebuild either sibling app.
