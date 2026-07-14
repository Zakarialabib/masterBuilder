> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# Master — Modularity Comparison & Gap-Fill Roadmap

This document does three things:

1. **Compares Master against modular/extensible software platforms** — CMS, app frameworks,
   low-code builders, automation tools, and open-source ecosystems — on the core features that
   make a modular architecture *work* (discovery, lifecycle, isolation, config, data, comms,
   marketplace, SDK stability).
2. **Proposes a gap-fill roadmap** grounded in the project's own audit
   ([DECISIONS.md §20](./DECISIONS.md)) and the patterns the comparison surfaces, extending the
   existing phase plan (A–O) without re-litigating what is already done.
3. **Framed Master as the convergent core (DROPPED — DECISIONS §51)** for its two sibling apps —
   **smeMaster** (business suite: CRM, mail, invoicing, automation) and **Simple-Signage**
   (digital signage: displays, playlists, cameras, vision) — and lays out the path to an
   *award-winning open-source business modular app*, applying the comparison's best practices.

> Audience: the maintainer / AI agent extending Master. Read
> [ARCHITECTURE.md](./ARCHITECTURE.md), [PLAN.md](./PLAN.md), and
> [MODULE-SYSTEM.md](./MODULE-SYSTEM.md) first. This doc assumes familiarity with the
> `Module` trait / capability-bus / `inventory` direction described in PLAN phases K–N.
>
> Sibling context: `c:/laragon/www/smeMaster` (652 Rust IPC commands / 14 domain modules per its
> `docs/06-ROADMAP/09-master-plan.md`) and `c:/laragon/www/simple-signage` (VitePress docs +
> `modularized.md` + `sdk/signage-source-sdk`). Master's `module-manifests/` is the **union** of
> both apps' features — but these sibling repos are READ-ONLY reference material only (DECISIONS §51).

---

# Part 1 — The Modularity Landscape

## 1.1 The field at a glance

Platforms are grouped by *kind of modularity*. "OSS?" marks whether the core is
open-source (not just "has a free tier").

| Platform | Kind | License | OSS? | Extension unit |
|----------|------|---------|------|----------------|
| WordPress | CMS | GPL-2.0+ | ✅ | plugins + themes + mu-plugins |
| Drupal | CMS / framework | GPL-2.0+ | ✅ | modules + themes + config (CMI) |
| Joomla | CMS | GPL-2.0+ | ✅ | components + modules + plugins |
| Odoo | ERP / app suite | LGPL-3.0 core / proprietary Enterprise | ⚠️ open-core | apps (Python pkg + manifest) |
| Magento | E-commerce | OSL-3.0 (Open Source) / Commerce proprietary | ⚠️ open-core | modules (composer + `di.xml`) |
| Strapi | Headless CMS | MIT | ✅ | plugins + content-type builder |
| Directus | Data platform | BSL 1.1 (fair-code) | ⚠️ source-available | extensions (interfaces, hooks, modules) |
| Frappe / ERPNext | App framework / ERP | GPL-3.0 | ✅ | apps + **doctypes** (dynamic models) |
| Appsmith | Low-code | Apache-2.0 | ✅ | datasources + JS + widgets |
| Budibase | Low-code | GPL-3.0 | ✅ | datasources + automations |
| ToolJet | Low-code | AGPL-3.0 | ✅ | datasources + queries |
| NocoDB | No-code DB | AGPL-3.0 | ✅ | "tables as apps" + plugins |
| n8n | Automation | Fair-code (Sustainable Use) | ⚠️ source-available | nodes + workflows |
| Home Assistant | Automation hub | Apache-2.0 | ✅ | integrations + **event bus** + HACS store |
| Nextcloud | Self-hosted suite | AGPL-3.0 | ✅ | apps + OCS API |
| Moodle | LMS | GPL-3.0 | ✅ | activity modules + blocks |
| Grafana | Observability | AGPL-3.0 | ✅ | plugins (panel / datasource / app) + signing |
| Kubernetes | Orchestration | Apache-2.0 | ✅ | operators + CRDs (declarative) |
| **Tauri** (your stack) | App framework | Apache-2.0 / MIT | ✅ | plugins (Rust crate + JS) + **capabilities** |
| VS Code | Editor | MIT core / marketplace EULA | ⚠️ core OSS | extensions (VSIX) + activation events |
| Shopify | Commerce SaaS | Proprietary | ❌ | apps (OAuth + extensions) + billing API |
| Atlassian (Forge/Connect) | Dev platform | Proprietary | ❌ | apps + **sandbox + permissions** |
| Salesforce | CRM platform | Proprietary | ❌ | managed packages + AppExchange |
| Retool | Low-code (cloud/self) | Proprietary | ❌ | resources + JS modules |

## 1.2 Core modularity feature matrix

The axes below are the things that actually determine whether a modular system scales past
~20 extensions. This is the lens Master should judge itself by.

| Platform | Discovery | Lifecycle | Isolation | Config model | Data model | Inter-module comms | Marketplace / Monetization | SDK stability |
|----------|-----------|-----------|-----------|--------------|------------|--------------------|----------------------------|---------------|
| WordPress | filesystem scan (`wp-content/plugins`) | enable/disable, no start/stop | **none** (shared PHP) | options API (KV) | shared MySQL | hooks (actions/filters) | 3rd-party .org repo, paid themes | loose, frequent breaking |
| Drupal | filesystem scan + `*.info.yml` | enable/disable, **dependency-ordered install** | none (shared PHP) | **CMI config API** (exportable) | Entity/Field API | **hooks + Symfony EventDispatcher** | drupal.org, paid distros | strict, semantic-versioned |
| Odoo | manifest `depends` + Python import | install/uninstall/upgrade, **dep-ordered** | process (workers) | ir.config_parameter (KV) | **Odoo ORM models** | ORM signals + bus | **official App Store (paid)** | versioned per major |
| Strapi | plugin folder + `package.json` | enable/disable | none (Node process) | plugin config files | **content-type builder (DB)** | hooks + services DI | marketplace (paid) | versioned |
| Frappe | `apps.txt` + bench | install/uninstall, **dep-ordered** | process (workers) | DocType fields + site config | **Doctype = dynamic table + form + API + perm** | document events + hooks | Frappe Cloud marketplace | strong, framework-level |
| Appsmith | datasource connectors | deploy/preview | container (self-host) | app + env config | datasource-bound | JS evaluation context | none (self-host OSS) | evolving |
| n8n | node folder + npm | activate/deactivate workflow | process + queue mode | credential store | workflow JSON | **event/node execution + webhooks** | n8n comm. nodes (paid) | stable node API |
| Home Assistant | integration manifest scan | setup/teardown, **dep-ordered** | process + **sandbox option** | YAML + UI + stores | registry/state | **central Event Bus** + services | **HACS** community store | strict, deprecation policy |
| Nextcloud | `appinfo/info.xml` scan | enable/disable, **dep-ordered** | none (PHP) | `occ` + config | shared DB + migrations | OCS API + hooks | **official App Store (paid)** | versioned |
| Grafana | plugin folder + signature | install/enable | **backend plugin = separate process** | plugin.json + provisioning | datasource models | datasource queries + backend | **plugin signing + marketplace** | signed, versioned |
| Kubernetes | CRD registration | reconcile loop | **pod/namespace isolation** | declarative YAML | CRDs (schema) | controllers + watches | Helm/OpearatorHub | strict API machinery |
| Tauri | Rust crate + `tauri::plugin!` | register at build | **capability/permission system** | `tauri.conf.json` + store | app-owned | commands + events | none first-party | strong, typed |
| VS Code | `package.json` contribution points | **activation events** | none (Electron main) | settings.json | workspace storage | API + commands + events | **huge marketplace (paid)** | strict, API proposals |
| Shopify | OAuth install + manifest | app install/uninstall | **hosted app (own infra)** | app config | Shopify DB (via API) | **webhooks** + App Bridge | **App Store + billing API (rev-share)** | versioned, stable |
| Atlassian Forge | manifest deploy | deploy/undeploy | **sandboxed FaaS runtime** | manifest + storage | Forge storage API | product events + triggers | **Marketplace (paid, rev-share)** | strict, managed runtime |
| Salesforce | package install | install/uninstall, **dep-ordered** | **multi-tenant managed runtime** | custom metadata/types | objects (dynamic) | platform events + Apex | **AppExchange (paid)** | strict, locked releases |

## 1.3 Open-source highlight (what the OSS field proves)

The open-source entries are the most instructive because they solve Master's exact problems
without a central vendor:

- **Discovery by scan + manifest** — WordPress, Drupal, Odoo, Frappe, Home Assistant, Nextcloud,
  Tauri all *scan a folder / register a crate* and read a manifest. **Master already does this**
  (`module-manifests/*.json` scan) — it is on the right track.
- **Dependency-ordered activation** — Drupal, Odoo, Frappe, Home Assistant, Nextcloud, Salesforce
  all topo-sort dependencies at boot. **Master shipped this in phase L** — a real state machine
  (`next_state`) plus topological boot over `dependencies`.
- **Dynamic data models as a first-class citizen** — **Frappe Doctypes**, **Strapi content-type
  builder**, **NocoDB**, **Appsmith datasources** generate table + form + API + permissions from
  one definition. This is the natural evolution of Master's DatabaseBuilder → CrudBuilder chain
  (see Part 2, Phase P).
- **A real event bus** — **Home Assistant** is the gold standard: every integration publishes/
  subscribes to a central event bus, and *automations* react to events. **n8n** does the same
  with workflows + webhooks. **Master shipped the EventBus in L and the automation engine in S** —
  declared `events` now route and drive `AutomationRule`s.
- **A capability/permission system** — **Tauri** (your own stack) and **Atlassian Forge** prove
  that per-module *capabilities* (what a module is allowed to touch) beat per-call checks. Master
  has the `CanStore/CanConfig/CanLog/CanEmit/CanEnqueue` capability-bus design but no runtime
  *enforcement* of which capabilities a module may request (Part 2, Phase Q).
- **Community distribution without a vendor** — **HACS** (Home Assistant) installs integrations
  from GitHub; **npm/composer** do the same for Node/PHP. Master has no remote catalog or
  install-from-URL story (Part 2, Phase R).
- **Extension signing / trust** — **Grafana** signs backend plugins; **WordPress.org** reviews
  them. Master has no trust model for third-party manifests (Part 2, Phase Q).

## 1.4 Where Master sits today (honest self-assessment)

| Axis | Master today | Field norm | Verdict |
|------|--------------|-----------|---------|
| Discovery | ✅ manifest scan at boot | ✅ standard | **Ahead/par** — auto-discovery with zero code change is exactly right |
| Lifecycle | ✅ real state machine + dep-ordered boot (L) | ✅ dep-ordered, guarded | **Par** — `next_state` + topological boot shipped |
| Isolation | ✅ trait + sidecar transport (N) | ✅ process/sandbox common | **Par** — embedded + sidecar both live |
| Config | ✅ KV + feature flags + app config | ✅ standard | **Par** |
| Data model | ✅ dynamic DDL/DML + CrudBuilder + **Model abstraction (P)** | ✅ dynamic models + auto API | **Par/Ahead** — `ModelDef` yields table+CRUD+API+perms |
| Inter-module comms | ✅ EventBus (L) + **automation engine (S)** | ✅ event bus standard | **Par** — events route; automations react |
| Marketplace | ❌ none (assets module deferred) | ✅ store common even in OSS | **Behind** — Phase R |
| SDK stability | ✅ typed IPC + Tauri-free SDK crate | ✅ typed common | **Ahead** — `master-modules` with no Tauri dep is a strong, portable contract |

**Takeaway:** Master's *contract, discovery, lifecycle, dynamic models, and event bus* are now at
par with the field (shipped in K–S). Remaining gaps: **capability enforcement + signing (Q),
distribution/marketplace (R), RBAC/tenancy (T), observability (U), convergence (CV), and the DX/
wizard track (V)** — sequenced in Parts 2–4.

---

# Part 2 — Gap-Fill Roadmap

This section is **audit-driven first, competitor-inspired second**. It closes the drift between
docs and code (DECISIONS §20) and then layers the modularity features the comparison shows are
table-stakes.

## 2.1 Audit item → phase map (DECISIONS §20)

All §20 items are **shipped** in PLAN phases K–S (verified against `PLAN.md`). The mapping below
is the design record; every row is done.

| # | Severity | Finding | Owner phase | Action |
|---|----------|---------|-------------|--------|
| 1 | release-blocker | CWD-relative manifests/migrations break installed bundle | **K** | `include_str!` migrations; `app.path().resolve_resource("module-manifests")`; CWD probe = dev-only fallback |
| 2 | release-blocker | `windows/create()` hardcodes `http://localhost:1420` | **K** | Use `WebviewUrl::App` for all created windows |
| 3 | high | `license_status`/`license_activate`/`entitlement_check` defined but **not registered** in `generate_handler!` | **K → I** | Register behind `feature = "licensing"` flag now; wire gating in phase I |
| 4 | high | `add_column` uses `DEFAULT ''` for all non-null types | **K** | Type-correct defaults: `INTEGER→0`, `REAL→0.0`, `BOOLEAN→0` |
| 5 | medium | `create_table drop_if_exists` non-atomic | **K** | Wrap `DROP; CREATE` in a transaction |
| 6 | medium | `run_migrations(...).ok()` swallows errors | **K** | Propagate; remove `current_version == 0` silent fallback |
| 7 | medium | `validate_identifier` has no reserved-word denylist | **K** | Add SQL reserved-word denylist (reject `SELECT`, `TABLE`, …) |
| 8 | medium | `auth_login` builds a new `LocalProvider` per call; trait never stored | **L** | Store `Arc<dyn AuthProvider>` in `AppState`; OAuth plugs in with zero consumer change |
| 9 | medium | `reqwest::Client::new()` has no timeout | **K** | Add default timeout + per-call override |
| 10 | low | `RwLock` vs `parking_lot::Mutex` inconsistent | **K/L** | Standardize on `parking_lot` (no poisoning) |
| 11 | low | `get_flag` re-reads + re-deserializes whole config every call | **K** | Cache flags like `EntitlementEngine` does |
| 12 | low | `required_tier` hardcoded `match` | **I/L** | Make feature→tier **declarative** from manifest (modules ship their own gating) |
| 13 | design gap | `select_rows` no `WHERE`/`ORDER BY`; update/delete only by `id` | **M** | Safe structured query: column–op–value triples, identifier-validated |
| 14 | design gap | queue `dequeue` exists but nothing polls it | **L/M** | Module workers register for queue names; `QueueService` becomes active |
| 15 | design gap | `health` hardcodes `auth: true` | **L** | Real per-subsystem health checks (esp. auth) |
| §22 | low/design | `RwLock` auth/licensing + no structured module error | **K/L** | Standardize `parking_lot`; add `AppError::Module { id, phase, message }` |

**Phase K is the gate.** Per PLAN, K must land *before* L's boot rewrite so L sits on resource
paths that already work in an installed bundle. Items 1, 2, 4, 5, 6, 7, 9, 10, 11 live in K;
item 3 registers in K but is *consumed* in I; items 8, 14, 15, §22 land with L.

## 2.2 Competitor-inspired gaps the current plan misses

The existing plan (A–O) is strong on *core mechanics* but silent on the *ecosystem* features the
comparison shows are expected. Each row is a gap + the competitor that proves it matters.

| Gap | Inspired by | Why it matters | Suggested phase |
|-----|-------------|----------------|-----------------|
| **Dynamic "Model" abstraction** (table↔form↔API↔permissions from one def) | Frappe Doctype, Strapi content-type builder, NocoDB | CrudBuilder is per-table; a Model generates all four surfaces at once — the leap from "builder" to "platform" | **P** |
| **Runtime capability enforcement** (modules declare *allowed* capabilities; host denies the rest) | Tauri capabilities, Atlassian Forge permissions | The `Can*` capability-bus is currently advisory; real isolation needs deny-by-default enforcement | **Q** |
| **Extension signing / trust** (Ed25519-signed manifests) | Grafana plugin signing, WordPress.org review | Pairs with the Ed25519 license; lets you trust (or quarantine) third-party manifests | **Q** |
| **Remote catalog + install-from-URL** (GitHub/registry source) | HACS, npm, composer | Distribution without a vendor; users add modules from a URL, not just bundled files | **R** |
| **Marketplace + billing surface** (paid modules/assets, rev-share) | Odoo App Store, Shopify Apps, Atlassian Marketplace | Monetization (MONETIZATION.md) needs a *destination*, not just an entitlement gate | **R** |
| **Outbound webhooks + event surface** | Shopify webhooks, Home Assistant automations, n8n | The in-process EventBus (L) should also emit externally so other systems can react | **S** ✅ (shipped) |
| **Automation/workflow engine** (react to events: if-this-then-that) | n8n, Home Assistant automations, Odoo automated actions | Closes the loop: modules emit events, automations act — no custom IPC per interaction | **S** |
| **RBAC / roles bound to modules & features** | Odoo, Directus, Retool, Salesforce | Today gating is plan-tier + feature flags only; no per-user role/permission | **T** |
| **Workspaces / multi-tenant** | Retool, Odoo, Directus, Salesforce | `cross_app modules.db` (O) stores shared data but no tenant isolation | **T** |
| **Module-owned migrations** | Drupal CMI, Odoo, Frappe, Nextcloud | Modules declare `tables` but there is no per-module migration runner for schema evolution | **T** |
| **Per-module i18n** | Drupal, WordPress | `i18n.ts` exists but modules can't ship their own translations | **T** |
| **Observability / per-module health + metrics** | Grafana, Kubernetes, Home Assistant | Fixes audit #15 properly and gives operators a real dashboard | **U** |
| **Mobile parity for modules** | Appsmith/Budibase/n8n self-host + Master's own Android fallback | Master already falls back to in-tab routing on Android; modules need a mobile contract | **U** |

## 2.3 Proposed gap-fill phases (extending A–O)

Phases A–O are largely sequenced in PLAN.md. The phases below **continue the numbering** and are
ordered so each depends only on what precedes it. Priorities: 🔴 must, 🟠 should, 🟡 nice.

### Phase K — Release-correctness audit 🔴
Ships audit #1,2,4,5,6,7,9,10,11 + §22 parking_lot. Registers the `licensing_*` IPC behind a
feature flag (#3) without consuming it yet. **Exit: `cargo tauri build` produces a bundle whose
migrations + manifests resolve from the installed location, and DDL defaults are type-correct.**

### Phase L — Module = behavior ✅ (done)
`Module` trait + `ModuleContext` capability-bus (#8, §22), `inventory` self-registration,
**real state machine** with `Failed{error}` + dependency-ordered boot (#17), **EventBus** as
`CanEmit` (#18, §14), queue workers (#14), real health (#15). **Exit: a compiled module can
`start()` through the trait, fail visibly, and publish/subscribe to events.**

### Phase M — Structured query + workers 🔴
Safe `WHERE`/`ORDER BY` on validated columns (#13), queue worker polling, so CrudBuilder and
future modules stop hitting the `id`-only ceiling. **Exit: CrudBuilder lists/filters/sorts
real data; a module can enqueue and a worker drains it.**

### Phase I — Entitlement engine 🟠
`licensing` module: `LicenseState` (Ed25519, HW binding) + `EntitlementEngine.check_entitlement`
gates `Module::start` (DECISIONS §21, MONETIZATION.md). Consumes the K-registered IPC. Make
feature→tier declarative (#12). Paywall UI (bottom-sheet mobile / modal desktop). **Exit: an
unentitled optional module stays `inactive` with a structured error.**

### Phase P — Dynamic Model abstraction ✅ (done) *(Frappe/Strapi-inspired)*
Promote CrudBuilder from per-table to a **Model**: one definition yields table (via dynamic DDL)
+ list/detail/forms (CrudBuilder) + typed API + permission hooks. The piece that turns Master
from "three builders" into "an app platform." **Exit: defining a Model generates DB + UI + API
with zero hand-written CRUD.**

### Phase Q — Capability enforcement + signing ✅ (done) *(new, Tauri/Forge/Grafana-inspired)*
Deny-by-default capability check at `Module::start` (module manifest lists allowed `Can*`, host
refuses the rest). Ed25519-signed module manifests; unsigned third-party manifests quarantined when
enforcement is enabled. **Exit: a module cannot grab a capability it didn't declare; untrusted
manifests don't load (in enforced mode).** See `docs/MODULE-SIGNING.md` and DECISIONS §30.
Implementing `CrmModule` (CV2 pilot) provisions its tables via the bus, proving the path end-to-end.

### Phase R — Remote catalog + marketplace 🟠 *(new, HACS/Odoo/Shopify-inspired)*
Install-from-URL registry (GitHub/registry source), a remote catalog the Modules page can browse,
and the `assets` module for premium template/block delivery (MONETIZATION §4). Marketplace surface
wired to the phase-I entitlement/billing. **Exit: a user adds a module from a URL and (if paid)
checks out through the entitlement engine.**

### Phase S — Event surface + automation engine ✅ (done)
Outbound webhooks subscribe to the EventBus; an automation engine (rule = trigger event + actions)
reacts to events without custom IPC. **Exit: an event can fan out to an external webhook and drive
an in-host automation.**

> **Also shipped (not in the original gap list):** **J** — asset pipeline for premium
> templates/blocks (SDK `AssetBundle` + frontend import/export + tests). A new **DX/wizard track
> (V1–V5)** — migrations import, CRUD pagination, theming, app-config, Setup Wizard — is defined in
> Part 4 and runs alongside Q–U.

### Phase T — RBAC, workspaces, module migrations, i18n 🟡 *(new)*
Role/permission system bound to modules & features; workspace/tenant isolation for `modules.db`;
per-module migration runner; per-module translation bundles. **Exit: a user role sees only its
entitled modules; a module evolves its schema via its own migrations.**

### Phase U — Observability + mobile parity 🟡 *(new, Grafana/K8s-inspired)*
Per-module health + metrics endpoint (properly closes #15), and a mobile contract so modules
render in the Android in-tab fallback. **Exit: an operator dashboard shows live per-module health;
a module works on desktop and mobile.**

## 2.4 Dependency graph (what blocks what)

```
K (audit) ─▶ L (trait/bus) ─▶ M (query/workers) ─▶ I (entitlements)
                                      │
                                      ├─▶ P (Models)      ─▶ Q (caps+sign) ─▶ R (catalog/market)
                                      │
                                      └─▶ S (webhooks+automation)
                                               └─▶ T (RBAC/tenancy/migrations/i18n)
                                                      └─▶ U (observability/mobile)
V (DX/wizard: V1 import · V2 CRUD · V3 theme · V4 config · V5 wizard) ─ runs alongside, needs P/I/J
```

K is the hard gate (PLAN §"Why K before L"). L is the architectural keystone — P, Q, I, S all
depend on the `Module` trait + EventBus existing. R depends on Q (trust) + I (billing). T depends
on P (models need permissions) and S (events need automation context).

## 2.5 Non-goals (carry forward from PLAN)

- No UI component library — raw Tailwind keeps modules portable.
- No IPC codegen — `bindings/internal.ts` stays hand-maintained.
- No runtime `libloading` of third-party binaries into the host — sidecar/standalone only (Phase N).
- No CWD-relative resource paths in release builds.
- No hardcoding of paywalls — monetization stays optional modules + Rust-authoritative gating.

## 2.6 Recommended next action

K–S are **shipped** (verified against `PLAN.md`). Next, in order: **Q** (capability enforcement +
signing) → **R** (catalog/marketplace) → **T** (RBAC/tenancy) → **U** (observability), in parallel
with the **CV** convergence track and the **EX** excellence track. The **V** DX/wizard track
(Part 4) is the highest-leverage *user-facing* work: **V1** (SQL/.db import) and **V2** (CRUD
pagination) mostly *expose backend that already exists*, so they are cheap wins that make the
modular story demo-ready fast.

---

# Part 3 — Master as the Convergent Core

> **Strategy doc:** `docs/CONVERGENCE.md` carries the full CV track (suite map, phase table,
> porting moves). The `CrmModule` (id `crm`) is the first live proof — a real `Module` that
> provisions its own tables via the capability bus (Phase Q infrastructure).

The comparison (Part 1) shows what "good modularity" looks like. The gap-fill roadmap (Part 2)
shows how to get there technically. This part answers the strategic question you actually asked:
**how do smeMaster + Simple-Signage, both already built on the same Tauri+Rust+React stack, fit
into Master so it becomes an award-winning open-source *business* modular app?**

## 3.1 The thesis: one core, two suites, one catalog

`Master` is the product (a builder app) — the shared-kernel thesis is dropped (DECISIONS §51).
[ARCHITECTURE.md §5](./ARCHITECTURE.md) already states this ("One core, many apps") and exposes
`AppConfig.active_suite` (signage | crm | …) as the switch. The evidence that it is real, not
aspirational:

- **Master's `module-manifests/` is the union of both apps' features.** `crm.json` carries
  `feature_flags: ["enable_crm"]` + `tool_types: ["crm"]` + tables/events/config; `display.json`
  carries `feature_flags: ["enable_displays", …]` and *subscribes* to `scheduler:activated`. The
  manifests already encode the suite split — Master just hasn't implemented the runtime that
  honors it yet.
- **smeMaster is the cautionary proof.** Its `docs/06-ROADMAP/09-master-plan.md` reports
  **652 Rust IPC commands across 14 domain modules** — precisely the sprawl [DECISIONS.md §15](./DECISIONS.md)
  warns about ("smeMaster 773-command explosion"). The `Module` trait + EventBus + capability-bus
  in PLAN phases L/M is the *antidote*: features stop being 652 bespoke commands and become
  behavior the host calls through one contract.
- **Simple-Signage is a read-only reference-pattern example (DECISIONS §51).** Its `sdk/signage-source-sdk` ("author once,
  register many") is the exact pattern PLAN §3 absorbed into the module model, and its
  `modularized.md` defines the manifest schema Master parses. The signage vertical is the
  demonstration that the same core powers a *completely different* business.

**The award story writes itself:** *one open-source Tauri core that ships both a business suite
(CRM + mail + invoicing + automation) and a signage suite — features are modules, not forks.*

## 3.2 Manifest → suite map (the convergence catalog)

Master's 60+ manifests classify cleanly into the three tiers the convergence needs. This is the
backlog for porting each sibling feature into a Master module (dropped — reference read-only, DECISIONS §51).

| Suite | Manifests (id) | Source app |
|-------|----------------|-----------|
| **Infrastructure** (shared kernel) | `db`, `database`, `logging`, `errors`, `error_reporter`, `config`, `state`, `bootstrap`, `orchestrator`, `system`, `network`, `queue`, `events`, `native_events`, `platform`, `device`, `android`, `mobile`, `window`, `tray`, `updater`, `update_tracker`, `background`, `auto_launch`, `data_cache`, `commands` | both |
| **Business** (smeMaster) | `crm`, `contacts`, `campaigns`, `calendar`, `tasks`, `invoicing`, `accounting`, `pos`, `composer`, `imap`, `smtp`, `jmap`, `microsoft_graph`, `pgp`, `deliverability`, `dns`, `vault`, `workflows` | smeMaster |
| **Signage** (Simple-Signage) | `display`, `playlist`, `media`, `camera`, `channel`, `vision`, `autonomous`, `scheduler`\* | Simple-Signage |
| **Cross-app** (either suite) | `ai`, `ai_gateway`, `ai_local`, `oauth`, `licensing`, `compliance`, `security`, `notifications`, `pairing`, `sync_engine`, `export`, `assets`, `hardware` | both |

\* `scheduler` is listed under Signage but is genuinely cross-app (both siblings ship a scheduler).
`erp`/`company` exist as *features* in smeMaster but not yet as Master manifests — add them during
the business port wave (§3.4 CV5).

## 3.3 Convergence strategy (four moves)

1. **Extract the shared kernel.** *(DROPPED §51 — reference sibling patterns read-only; do not copy code into Master.)* The "core essentials" (db/auth/logging/config/network/queue/
   windows/events/licensing/orchestrator/state) are *duplicated* in both siblings
   (`smeMaster/src-tauri/commands/core.rs`, `db/`, `licensing/`, `events/`, `orchestrator/`;
   `simple-signage/src-tauri/src/{config,events,orchestrator,licensing,state,logging}.rs`). Promote
   the convergent subset into Master's `src-tauri` + `crates/modules` (already the plan). Neither
   sibling should re-implement these.
2. **Make `active_suite` the only fork point.** Boot the same binary; `AppConfig.active_suite`
   selects which *app-essentials* layer loads. Business features are gated by their existing
   `feature_flags` (`enable_crm`, `enable_displays`, …) already present in the manifests — no new
   schema needed.
3. **Port features as `Module`s, not commands.** *(DROPPED §51 — reference sibling patterns read-only; do not copy code into Master.)* Each sibling feature (e.g. smeMaster's
   `commands/crm.rs` + `src/features/crm`, simple-signage's `src-tauri/src/display` + `playlist`)
   becomes a real `Module` against the Master trait, reusing its *reference implementation* as the
   port source. The sibling UI consumes it unchanged via the stable IPC/Model contract.
4. **Treat manifests as the catalog, not decoration.** The `feature_flags` / `tool_types` /
   `tables` / `events` / `config_fields` already in the JSONs become the live registry the Modules
   page, CrudBuilder, EventBus, and entitlement engine all read.

## 3.4 Reframed roadmap: add a Convergence track + an Excellence track

The K–U phases from Part 2 remain the technical backbone. Two cross-cutting tracks ride on top:

- **CV (Convergence)** — the work that turns Master from "a skeleton" into "the kernel both apps
  run on." This is the new, strategically urgent track.
- **EX (Excellence)** — the OSS "award hygiene" Master should *inherit* from its siblings (docs,
  i18n, tests, CI, security, a11y, governance). Both siblings already do most of this; Master
  adopts it rather than reinventing it.

| Phase | Track | Deliverable | Depends on |
|-------|-------|-------------|------------|
| **CV1** | Convergence (DROPPED §51) | Shared-kernel extraction: lift the duplicated core-essentials from both siblings into Master; `active_suite` boot switch wired | K (bundle-correct paths) |
| **CV2** | Convergence (DROPPED §51) | **Pilot business module — CRM**: reference smeMaster's `commands/crm.rs` + `features/crm` as read-only pattern; tables/events/config flow through Master | L (trait + EventBus) |
| **CV3** | Convergence (DROPPED §51) | **Pilot signage module — Display/Playlist**: reference simple-signage's `display`/`playlist` as read-only pattern; reacts to `scheduler:activated` via Master EventBus | L |
| **CV4** | Convergence | App-suite selection + `feature_flags` gating: same binary serves `crm` and `signage` suites; Modules page filters by suite | CV1–CV3 |
| **CV5** | Convergence (DROPPED §51) | **Full port wave** (dependency-ordered): Business (`contacts→campaigns→calendar→tasks→invoicing→accounting→pos→mail{imap,smtp,pgp,jmap,ms_graph}→deliverability→vault→workflows→automation→ai/rag→compliance→oauth→pairing→sync_engine`, + add `erp`/`company`); Signage (`media→camera→channel→hardware→vision→ai_local/gateway→autonomous→scheduler→export→sync`) | CV4, M (structured query) |
| **EX1** | Excellence | Docs site: adopt simple-signage's VitePress structure; consolidate the 14 `docs/*.md` into a navigable handbook + a **module-authoring guide** | — |
| **EX2** | Excellence | i18n pipeline: adopt smeMaster's locale set (ar/en/fr/it/ja) + module-manifests ship translations (closes Part 2 Phase T i18n gap) | — |
| **EX3** | Excellence | Tests + CI: adopt both siblings' vitest + playwright + `release-please` + CI workflows into Master | — |
| **EX4** | Excellence | Security posture: adopt SECURITY.md + SECURITY-AUDIT + signing (closes Part 2 Phase Q trust gap) | Q |
| **EX5** | Excellence | Accessibility: adopt simple-signage's `accessibility.ts` / `useAccessibility` primitives | — |
| **EX6** | Excellence | Governance/license: CODEOWNERS, CONTRIBUTING, AGENTS.md, clear LICENSE, ADOPTERS list | — |

> **Why CV before more features:** until CV1–CV3 land, Master is a skeleton and the siblings stay
> forked. The pilot modules (CV2/3) were intended to *prove the porting pattern* on the two highest-value features
> (business CRM, signage Display) so CV5 is mechanical, not exploratory. Run **K and CV1 in
> parallel** — K makes paths bundle-correct, CV1 moves shared code in; they meet at the boot switch.

## 3.5 The "award-winning OSS business modular app" scorecard

Each dimension is a best-practice pulled from the Part 1 comparison, scored against Master today,
with the phase that closes it. This is the scorecard a judge (or a serious business user) would
run.

| # | Award dimension | Best-practice from comparison | Master today | Closes in |
|---|-----------------|------------------------------|--------------|-----------|
| 1 | Plug-and-play extensibility | Drupal/Odoo/HA: scan + **dependency-ordered** boot | ✅ scan, ❌ no dep-order | K (audit #17) → L |
| 2 | **Dynamic data modeling** (the business-app killer) | Frappe Doctype, Strapi content-type builder, NocoDB | ⚠️ builders exist, no Model abstraction | **P** |
| 3 | Event-driven automation | Home Assistant, n8n | ❌ events declared, not routed | L (EventBus) → S (automation) |
| 4 | Enterprise trust | Tauri capabilities, Atlassian Forge, Grafana signing | ⚠️ capability-bus designed, no enforcement | **Q** |
| 5 | Ecosystem / marketplace | Odoo App Store, Shopify Apps, HACS | ❌ none | **R** |
| 6 | Access control (RBAC / multi-tenant) | Odoo, Directus, Salesforce | ❌ flags only | **T** |
| 7 | Observability | Grafana, Kubernetes | ❌ health hardcoded | **U** |
| 8 | Internationalization | Drupal, WordPress, smeMaster (ar/en/fr/it/ja) | ⚠️ `i18n.ts`, no module i18n | EX2 / T |
| 9 | Documentation | simple-signage VitePress, smeMaster 40+ md | ⚠️ 14 md, no site | **EX1** |
| 10 | Tests / CI | both siblings (vitest+playwright+release-please) | ⚠️ check/tsc/vite only | **EX3** |
| 11 | Security posture | both siblings (SECURITY.md / AUDIT) | ⚠️ partial | **EX4** / Q |
| 12 | Accessibility | simple-signage accessibility primitives | ❌ none | **EX5** |
| 13 | Governance / license clarity | both siblings (CODEOWNERS/CONTRIBUTING/AGENTS/LICENSE) | ⚠️ partial | **EX6** |
| 14 | **Convergence / multi-app** (the differentiator) | — (no competitor does this) | ⚠️ designed, not realized | **CV track** |

**The three that win the demo (prioritize):** #2 Dynamic Models, #3 Event bus + Automation, and
#14 Convergence. Together they let a user *define a CRM object, wire an automation that fires on
its event, and watch it run* — in an open-source desktop app whose same core also drives signage.
That combination is what separates "a modular app" from "an award-winning open-source business
modular platform."

## 3.6 What the siblings already hand you

You do not start the Excellence track from zero — both apps already ship what Master needs:

- **smeMaster** → 2,470 TS + 735 Rust tests, locale set (ar/en/fr/it/ja), 40+ docs, SECURITY.md +
  SECURITY-AUDIT.md, AGENTS.md, CONTRIBUTING.md, LICENSE, and the *reference implementations* for
  every business module (read-only reference, not ported — DECISIONS §51).
- **Simple-Signage** → VitePress docs site, `modularized.md` (the manifest schema),
  `sdk/signage-source-sdk`, accessibility primitives, CI/release workflows, and the *reference
  implementations* for every signage module.

Master's job is to **be the kernel and adopt the hygiene** — not to rebuild either app.

## 3.7 Recommended next action (concrete)

1. **Start K + CV1 in parallel.** *(DROPPED §51 — the CV convergence track was dropped; Master is a builder app and siblings are read-only reference.)* K makes resource paths bundle-correct; CV1 would have moved the duplicated
   shared kernel out of both siblings into Master and wires `active_suite`.
2. **As soon as L lands, run CV2 (CRM) and CV3 (Display) as the pilot ports.** These prove the
   `Module`-trait + EventBus + manifest-driven pattern on the two flagship features.
3. **Stand up EX1 (docs site) + EX3 (tests/CI) early** — they are cheap (adopt, don't build) and
   they are what makes the project *look* award-ready to outsiders before the deeper phases land.
4. **Treat the scorecard (§3.5) as the acceptance checklist** for "award-winning": a phase isn't
   done until its row is green.

---

# Part 4 — Migrations, CRUD Ergonomics, Theming, App-Config & the Setup Wizard

This part answers the concrete DX ask: **SQL/migration-file/.db import (drag-and-drop into the
DatabaseBuilder), CRUD filters + pagination, theming customization, app configuration, and a
step-by-step wizard where the module system and the stepper help each other.** Everything below
is verified against the current source (Master + both siblings), and the roadmap phases are
reconciled with `PLAN.md` (which already ships K–S).

## 4.1 What is already real (code-verified)

| Capability | Status | Evidence |
|------------|--------|----------|
| Table create/drop, row insert/delete, schema tools (add column/index/FK) | ✅ done | `src/routes/DatabaseStudio.tsx` |
| Auto CRUD from schema + single-column `like` filter + `order_by`/`desc` | ✅ done (no pagination, single filter) | `src/routes/CrudBuilder.tsx`, `useQueryRows` |
| **Backend pagination** (`limit`/`offset`) + multi-filter + order | ✅ done in Rust | `src-tauri/src/db/dynamic.rs` (`LIMIT ? OFFSET ?`, `req.limit.min(1000)`) |
| Dark/light toggle, feature flags, license panel | ✅ done (theming = dark bit only) | `src/routes/Settings.tsx`, `src/stores/index.ts` (`useUi.dark`) |
| SQL / `.db` / JSON-bundle import in DatabaseBuilder | ❌ missing | no import IPC; `module-manifests` import only |
| Real theming (accent/radius/density), structured app-config UI, wizard | ❌ missing | none present |

**Implication:** pagination is a *frontend-only* gap (backend already supports it); import,
theming, app-config and the wizard are net-new.

## 4.2 Migrations & file import (drag-and-drop into DatabaseBuilder)

Grounded in how the siblings already do it:

- **smeMaster** moved SQL migrations to Rust — `src/shared/services/db/migrations.ts` is now a
  stub that logs *"migrations are handled by Rust backend automatically"*, and
  `src-tauri/src/db/migrations.rs` runs `*.sql` on startup (transaction + `schema_migrations`
  record). That is exactly the pattern to expose to *users*.
- **Simple-Signage** `src/core/data/DataPortability.ts` does export/import of a portable **JSON
  data bundle** (`exportAll` / `importFromFile`) plus a LocalStorage→SQLite migration
  (`migrations/index.ts`). That is the "import a db/data file" pattern.

**Proposal — an import dropzone in `DatabaseStudio`** accepting three sources, all through the
existing progress + try-catch notify contract ([DECISIONS §10](./DECISIONS.md)):

| Source | Handling | Reuses |
|--------|----------|--------|
| `.sql` | Safe executor: split statements (respect `BEGIN…END` so trigger bodies survive — see simple-signage's `splitStatements`), identifier-allowlist on `CREATE`, run inside one transaction, record in `schema_migrations` | Master's own `run_migrations` (`src-tauri/src/db/mod.rs`) |
| `.db` / `.sqlite` | `ATTACH` and surface its tables for import (copy into `master.db` or register as a read source) | SQLite `ATTACH DATABASE` |
| `.json` | DataPortability-style bundle: map rows into existing/new tables | simple-signage `DataPortability` |

New IPC: `db_import_sql` / `db_import_db` / `db_import_bundle` (or one `db_import_file({kind,
bytes})`). Flow: **parse → preview (tables/rows to add) → confirm → apply with progress toasts**,
mirroring the module-install UX. This turns Master's core migration runner into a *user-facing*
feature and closes the "bring your own schema/data" gap that smeMaster and Simple-Signage each
solved partially.

## 4.3 CRUD: filters + pagination

Backend is ready (§4.1). UI work only:

- Wire `useQueryRows` pagination (`limit`/`offset` → page size + page index) into `CrudBuilder`.
- Replace the single filter with a **multi-filter builder** (add/remove rows; `op` ∈
  `equals|like|gt|lt|in`; column picker). Keep `order_by`/`desc`.
- This is the **list/table surface for every `Model`** (Phase P) — the Frappe/Strapi list view
  that makes a business app usable at scale, and a prerequisite for the CRM demo (Part 3 §3.5).

## 4.4 Theming customization

Today: `useUi.dark` flips `document.documentElement.classList`. **Proposal:** a `Theme` object —
`{ mode: dark|light|system, accent, radius, density }` — stored in app config (KV) and applied via
**CSS custom properties** (adopt simple-signage's theme tokens / smeMaster's `ui-tokens.ts`).
Per-suite default theme (business vs signage). Block-Editor templates reference theme vars so
premium templates (Phase J) adapt automatically. This is the "theming customization" surface and
feeds the wizard's Theme step (§4.6).

## 4.5 App configuration surface

Today: feature flags (KV) + `active_suite` + license tier. **Proposal:** a structured `AppConfig`
UI the Settings page renders — suite selector, locale (ties to i18n), theme (§4.4), feature flags,
default route, data-retention. Critically, modules already declare `config_fields` in their
manifests; **Settings renders those fields** (Phase I/P already expect this). This is the "app
configurations" surface and the wizard's Config step.

## 4.6 The Setup Wizard — the stepper that ties modules + builders together

**Core idea: the module system and the stepper help each other.**

- **Modules help the wizard.** A module can *contribute* wizard steps via its manifest (a
  `wizard_steps` field, or a registered step component). Installing a module can extend
  onboarding — exactly Odoo's config wizards / Drupal install profiles / Shopify app setup.
- **The wizard helps modules.** It walks the user through turning declarations into a *running
  app* and **emits** a coherent result: manifest + `AppConfig` + feature flags + theme. The
  builders (Model, Crud, Block) are the *engines behind the steps*. No code per module.

**Step flow:**

| # | Step | Engine | Writes |
|---|------|--------|--------|
| 1 | **Suite** | `active_suite` | business (smeMaster) / signage (Simple-Signage) / blank |
| 2 | **Modules** | Modules page + entitlements (Phase I) | feature flags; `infrastructure` always on |
| 3 | **Data Model** | Model Builder (Phase P) + import dropzone (§4.2) | `ModelDef` → table+CRUD+API+perms |
| 4 | **CRUD / Lists** | CrudBuilder (§4.3) | list/detail/form + filter/pagination defaults |
| 5 | **Pages** | Block Editor + Phase J templates | layouts/dashboards from Models + blocks |
| 6 | **Theme** | theming (§4.4) | accent/radius/density per suite |
| 7 | **App Config** | app-config (§4.5) | locale, defaults, retention |
| 8 | **Review & Activate** | `module_ensure_active` | manifest + config; progress toast |

**Why this is the differentiator:** a new module automatically surfaces its `config_fields`,
`tables`, `events`, and optional `wizard_steps` in the wizard — the stepper and the modular
system co-generate each other. For an award-winning OSS business app, a great first-run wizard is
a conversion lever (Shopify/Odoo/Drupal all prove it); here it is *generated from the module
contract*, not hand-built.

## 4.7 Updated award scorecard rows

| # | Award dimension | Best-practice | Master today | Closes in |
|---|-----------------|--------------|--------------|-----------|
| 15 | **First-run onboarding / wizard** | Shopify app setup, Odoo wizards, Drupal profiles | ❌ none | **V5** |
| 16 | **Data import / migration** | smeMaster Rust migrations, Simple-Signage `DataPortability` | ⚠️ core runner only, no user import | **V1** |
| 17 | **CRUD ergonomics (filters + pagination)** | Frappe/Strapi list views | ⚠️ backend ready, UI partial | **V2** |
| 18 | **Theming** | simple-signage tokens, smeMaster `ui-tokens` | ❌ dark bit only | **V3** |
| 19 | **App configuration UI** | Odoo settings, Directus | ⚠️ flags only | **V4** |

## 4.8 Phases V1–V5 (the DX/wizard track)

| Phase | Deliverable | Depends on |
|-------|-------------|------------|
| **V1** | **Migrations & file import** — drag-drop `.sql`/`.db`/`.json` into DatabaseBuilder; `db_import_*` IPC; safe executor reusing Rust `run_migrations`; staged preview→apply | — |
| **V2** | **CRUD filters + pagination** — wire backend `limit`/`offset` + multi-filter into CrudBuilder; list surface for Models | — (backend ready) |
| **V3** | **Theming customization** — `Theme` (mode/accent/radius/density) via CSS vars + app config; per-suite default; adopt sibling tokens | — |
| **V4** | **App configuration surface** — structured `AppConfig` UI (suite, locale, theme, flags, defaults); manifest `config_fields` rendered | V3 |
| **V5** | **Setup Wizard (stepper)** — modules contribute steps; wizard emits manifest+config; first-run + "add module" flows | P (models), I (entitlements), J (templates), V3, V4 |

> **Cheap wins first:** V1 and V2 are largely *exposing what already exists* (Rust migration
> runner; backend pagination) through the UI — high perceived value, low risk. V3/V4 are small
> (CSS vars + a Settings rewrite). V5 is the capstone that makes the whole modular story
> demo-ready.

---

*Comparison facts reflect each project's publicly documented extension model as of the doc date.
Master specifics are drawn from `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/MODULE-SYSTEM.md`,
`docs/MODULE-CONTRACT.md`, `docs/MONETIZATION.md`, and `docs/DECISIONS.md` (§15–§22). Sibling
facts are drawn from `c:/laragon/www/smeMaster/docs/06-ROADMAP/09-master-plan.md` (652 IPC
commands / 14 modules), `c:/laragon/www/simple-signage/docs/` (VitePress + `modularized.md` +
`sdk/signage-source-sdk`), and the shared `module-manifests/` catalog in this repo.*
