# Master — Modularity Comparison & Gap-Fill Roadmap

This document does three things:

1. **Compares Master against modular/extensible software platforms** — CMS, app frameworks,
   low-code builders, automation tools, and open-source ecosystems — on the core features that
   make a modular architecture *work* (discovery, lifecycle, isolation, config, data, comms,
   marketplace, SDK stability).
2. **Proposes a gap-fill roadmap** grounded in the project's own audit
   ([DECISIONS.md §20](./DECISIONS.md)) and the patterns the comparison surfaces, extending the
   existing phase plan (A–O) without re-litigating what is already done.
3. **Frames Master as the convergent core** for its two sibling apps —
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
> both apps' features — the catalog the convergence targets.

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
  all topo-sort dependencies at boot. **Master plans this (PLAN phase L) but does not do it yet**
  — today `transition()` allows any→any and `start()` always succeeds.
- **Dynamic data models as a first-class citizen** — **Frappe Doctypes**, **Strapi content-type
  builder**, **NocoDB**, **Appsmith datasources** generate table + form + API + permissions from
  one definition. This is the natural evolution of Master's DatabaseBuilder → CrudBuilder chain
  (see Part 2, Phase P).
- **A real event bus** — **Home Assistant** is the gold standard: every integration publishes/
  subscribes to a central event bus, and *automations* react to events. **n8n** does the same
  with workflows + webhooks. Master declares `events` in manifests but nothing routes them yet
  (PLAN L, DECISIONS §18).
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
| Lifecycle | ⚠️ persisted status, no real transitions | ✅ dep-ordered, guarded | **Behind** — fix in phase L (audit #17) |
| Isolation | ⚠️ trait designed, sidecar deferred | ✅ process/sandbox common | **Partial** — embedded-only now; sidecar (N) gives real isolation |
| Config | ✅ KV + feature flags | ✅ standard | **Par** |
| Data model | ⚠️ dynamic DDL/DML + CrudBuilder | ✅ dynamic models + auto API | **Behind** — no "Model" abstraction yet (Phase P) |
| Inter-module comms | ❌ events declared, not routed | ✅ event bus standard | **Behind** — EventBus (L) is the unlock |
| Marketplace | ❌ none (assets module deferred) | ✅ store common even in OSS | **Behind** — Phase R |
| SDK stability | ✅ typed IPC + Tauri-free SDK crate | ✅ typed common | **Ahead** — `master-modules` with no Tauri dep is a strong, portable contract |

**Takeaway:** Master's *contract and discovery* are already best-in-class for a desktop core.
The gaps are **real lifecycle + event bus + dynamic models + distribution**, all of which the
existing plan (K–N) and this roadmap address.

---

# Part 2 — Gap-Fill Roadmap

This section is **audit-driven first, competitor-inspired second**. It closes the drift between
docs and code (DECISIONS §20) and then layers the modularity features the comparison shows are
table-stakes.

## 2.1 Audit item → phase map (DECISIONS §20)

Every item in the §20 correctness audit gets a home. Severity drives ordering: release-blockers
and highs first, then mediums, then lows.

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
| **Outbound webhooks + event surface** | Shopify webhooks, Home Assistant automations, n8n | The in-process EventBus (L) should also emit externally so other systems can react | **S** |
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

### Phase L — Module = behavior 🔴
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

### Phase P — Dynamic Model abstraction 🟠 *(new, Frappe/Strapi-inspired)*
Promote CrudBuilder from per-table to a **Model**: one definition yields table (via dynamic DDL)
+ list/detail/forms (CrudBuilder) + typed API + permission hooks. The piece that turns Master
from "three builders" into "an app platform." **Exit: defining a Model generates DB + UI + API
with zero hand-written CRUD.**

### Phase Q — Capability enforcement + signing 🟠 *(new, Tauri/Forge/Grafana-inspired)*
Deny-by-default capability check at `Module::start` (module manifest lists allowed `Can*`, host
refuses the rest). Ed25519-signed module manifests; unsigned third-party manifests quarantined.
**Exit: a module cannot grab a capability it didn't declare; untrusted manifests don't load.**

### Phase R — Remote catalog + marketplace 🟠 *(new, HACS/Odoo/Shopify-inspired)*
Install-from-URL registry (GitHub/registry source), a remote catalog the Modules page can browse,
and the `assets` module for premium template/block delivery (MONETIZATION §4). Marketplace surface
wired to the phase-I entitlement/billing. **Exit: a user adds a module from a URL and (if paid)
checks out through the entitlement engine.**

### Phase S — Event surface + automation engine 🟡 *(new, n8n/HA/Shopify-inspired)*
Outbound webhooks subscribe to the EventBus; an automation engine (rule = trigger event + actions)
reacts to events without custom IPC. **Exit: an event can fan out to an external webhook and drive
an in-host automation.**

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

Start **Phase K** immediately: it is small, mostly mechanical (bundle resources, fix DDL defaults,
add timeouts/caching, standardize locks) and it unblocks every later phase by making the boot
paths bundle-correct before the round-2 rewrite. Track each §20 item as its own checklist entry
so the audit is provably closed, not silently re-drifted.

---

# Part 3 — Master as the Convergent Core

The comparison (Part 1) shows what "good modularity" looks like. The gap-fill roadmap (Part 2)
shows how to get there technically. This part answers the strategic question you actually asked:
**how do smeMaster + Simple-Signage, both already built on the same Tauri+Rust+React stack, fit
into Master so it becomes an award-winning open-source *business* modular app?**

## 3.1 The thesis: one core, two suites, one catalog

`Master` is not a third app — it is the **shared kernel** both siblings should boot against.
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
- **Simple-Signage is the portability proof.** Its `sdk/signage-source-sdk` ("author once,
  register many") is the exact pattern PLAN §3 absorbed into the module model, and its
  `modularized.md` defines the manifest schema Master parses. The signage vertical is the
  demonstration that the same core powers a *completely different* business.

**The award story writes itself:** *one open-source Tauri core that ships both a business suite
(CRM + mail + invoicing + automation) and a signage suite — features are modules, not forks.*

## 3.2 Manifest → suite map (the convergence catalog)

Master's 60+ manifests classify cleanly into the three tiers the convergence needs. This is the
backlog for porting each sibling feature into a Master module.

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

1. **Extract the shared kernel.** The "core essentials" (db/auth/logging/config/network/queue/
   windows/events/licensing/orchestrator/state) are *duplicated* in both siblings
   (`smeMaster/src-tauri/commands/core.rs`, `db/`, `licensing/`, `events/`, `orchestrator/`;
   `simple-signage/src-tauri/src/{config,events,orchestrator,licensing,state,logging}.rs`). Promote
   the convergent subset into Master's `src-tauri` + `crates/modules` (already the plan). Neither
   sibling should re-implement these.
2. **Make `active_suite` the only fork point.** Boot the same binary; `AppConfig.active_suite`
   selects which *app-essentials* layer loads. Business features are gated by their existing
   `feature_flags` (`enable_crm`, `enable_displays`, …) already present in the manifests — no new
   schema needed.
3. **Port features as `Module`s, not commands.** Each sibling feature (e.g. smeMaster's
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
| **CV1** | Convergence | Shared-kernel extraction: lift the duplicated core-essentials from both siblings into Master; `active_suite` boot switch wired | K (bundle-correct paths) |
| **CV2** | Convergence | **Pilot business module — CRM**: implement `crm.json` as a real `Module` reusing smeMaster's `commands/crm.rs` + `features/crm` as reference; tables/events/config flow through Master | L (trait + EventBus) |
| **CV3** | Convergence | **Pilot signage module — Display/Playlist**: implement `display.json` (+`playlist`) reusing simple-signage's `display`/`playlist`; reacts to `scheduler:activated` via Master EventBus | L |
| **CV4** | Convergence | App-suite selection + `feature_flags` gating: same binary serves `crm` and `signage` suites; Modules page filters by suite | CV1–CV3 |
| **CV5** | Convergence | **Full port wave** (dependency-ordered): Business (`contacts→campaigns→calendar→tasks→invoicing→accounting→pos→mail{imap,smtp,pgp,jmap,ms_graph}→deliverability→vault→workflows→automation→ai/rag→compliance→oauth→pairing→sync_engine`, + add `erp`/`company`); Signage (`media→camera→channel→hardware→vision→ai_local/gateway→autonomous→scheduler→export→sync`) | CV4, M (structured query) |
| **EX1** | Excellence | Docs site: adopt simple-signage's VitePress structure; consolidate the 6 `docs/*.md` into a navigable handbook + a **module-authoring guide** | — |
| **EX2** | Excellence | i18n pipeline: adopt smeMaster's locale set (ar/en/fr/it/ja) + module-manifests ship translations (closes Part 2 Phase T i18n gap) | — |
| **EX3** | Excellence | Tests + CI: adopt both siblings' vitest + playwright + `release-please` + CI workflows into Master | — |
| **EX4** | Excellence | Security posture: adopt SECURITY.md + SECURITY-AUDIT + signing (closes Part 2 Phase Q trust gap) | Q |
| **EX5** | Excellence | Accessibility: adopt simple-signage's `accessibility.ts` / `useAccessibility` primitives | — |
| **EX6** | Excellence | Governance/license: CODEOWNERS, CONTRIBUTING, AGENTS.md, clear LICENSE, ADOPTERS list | — |

> **Why CV before more features:** until CV1–CV3 land, Master is a skeleton and the siblings stay
> forked. The pilot modules (CV2/3) *prove the porting pattern* on the two highest-value features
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
| 9 | Documentation | simple-signage VitePress, smeMaster 40+ md | ⚠️ 6 md, no site | **EX1** |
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
  every business module (the port source for CV5).
- **Simple-Signage** → VitePress docs site, `modularized.md` (the manifest schema),
  `sdk/signage-source-sdk`, accessibility primitives, CI/release workflows, and the *reference
  implementations* for every signage module.

Master's job is to **be the kernel and adopt the hygiene** — not to rebuild either app.

## 3.7 Recommended next action (concrete)

1. **Start K + CV1 in parallel.** K makes resource paths bundle-correct; CV1 moves the duplicated
   shared kernel out of both siblings into Master and wires `active_suite`.
2. **As soon as L lands, run CV2 (CRM) and CV3 (Display) as the pilot ports.** These prove the
   `Module`-trait + EventBus + manifest-driven pattern on the two flagship features.
3. **Stand up EX1 (docs site) + EX3 (tests/CI) early** — they are cheap (adopt, don't build) and
   they are what makes the project *look* award-ready to outsiders before the deeper phases land.
4. **Treat the scorecard (§3.5) as the acceptance checklist** for "award-winning": a phase isn't
   done until its row is green.

---

*Comparison facts reflect each project's publicly documented extension model as of the doc date.
Master specifics are drawn from `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/MODULE-SYSTEM.md`,
`docs/MODULE-CONTRACT.md`, `docs/MONETIZATION.md`, and `docs/DECISIONS.md` (§15–§22). Sibling
facts are drawn from `c:/laragon/www/smeMaster/docs/06-ROADMAP/09-master-plan.md` (652 IPC
commands / 14 modules), `c:/laragon/www/simple-signage/docs/` (VitePress + `modularized.md` +
`sdk/signage-source-sdk`), and the shared `module-manifests/` catalog in this repo.*
