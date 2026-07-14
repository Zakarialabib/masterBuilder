# Module Manifests — what they are, and how they power demos

> Plain-language guide. If you've never touched a `module-manifests/*.json`
> file and wonder what it does or why it matters for the catalog/demos, start
> here. Written 2026-07-14 alongside the RBAC (T) + catalog-metadata work
> (DECISIONS §42).

---

## 1. The one-sentence version

A **module manifest** is a small JSON file (`module-manifests/<id>.json`) that
*declares* what a module is and what it needs — its tables, events, config, and
capabilities — without containing any logic. It is the **contract** between a
module and the host. The host reads all manifests at boot, builds the Modules
page from them, and (for real modules) lets the module's Rust code provision
its schema through the capability bus.

Think of it like a **shipping label + parts list**: the host reads the label,
knows what the box contains, and where it belongs — before opening it.

---

## 2. Why manifests exist (the thesis)

Master's whole point is *own everything without forking*: features ship as
**modules** that plug into one core. A module is portable — the same manifest
contract is a single reference pattern (read-only), so the same module design
can be studied across the reference repos **Simple-Signage** and **smeMaster**
without being ported (that's the "convergent kernel" goal; see
`docs/platform/modular-comparison-and-roadmap.md`).

The manifest is what makes that portable: it describes the module in a
Tauri-free, app-agnostic way. The runtime (`crates/modules` SDK) parses it; the
host (`src-tauri`) turns it into a live `ModuleInfo`.

---

## 3. The schema (v1) — field by field

| Field | Meaning | Example |
|-------|---------|---------|
| `id` | stable slug, unique (`snake_case`) | `"crm"` |
| `name` | human label | `"CRM"` |
| `version` | semver | `"0.1.0"` |
| `manifest_version` | schema version (SDK default `1`) | `1` |
| `description` | what it does | `"Customer relationship management"` |
| `classification` | `infrastructure` \| `optional` \| `app` | `"app"` |
| `mode` | `embedded` \| `sidecar` \| `standalone` (how it runs) | `"embedded"` |
| `dependencies` | other modules it needs | `[{ "module": "db", "required": true }]` |
| `tables` | DB tables it owns | `[{ "name": "crm_contacts" }]` |
| `events` | events it publishes/subscribes | `[{ "name": "contact.created", "direction": "publishes" }]` |
| `config_fields` | user-configurable settings | `[{ "key": "refresh_interval", "type": "number", "default": 30 }]` |
| `capabilities` | deny-by-default permission allowlist (Phase Q) | `["schema_provision", "db_read", "db_write", "emit"]` |
| `always_active` | start at boot? | `false` |
| `signature` | Ed25519 trust signature (Phase Q) | `{ "key_id": "dev", "signature": "…" }` |

`config_fields` types: `string` \| `number` \| `boolean` \| `select` \| `secret`.
`capabilities` (snake_case, deny-by-default): `schema_provision`, `db_read`,
`db_write`, `config_read`, `config_write`, `emit`, `entitlement`,
`network_fetch`, `filesystem_read`, `filesystem_write`, `module_request`, or
`*` (grant-all, infrastructure/core only). A module can only *use* a capability
it declared — the `CapabilityGate` blocks anything else.

---

## 4. The live demo you already have: `crm`

The best way to *get* manifests is to see one working end-to-end.

`module-manifests/crm.json` is a **real, signed module**. On boot the registry
scans it; because `crm` is registered with a real Rust implementation
(`CrmModule` in `src-tauri/src/modules/mod.rs`), when it starts it:

1. reads its own manifest `capabilities` (`schema_provision`, `db_read`,
   `db_write`, `emit`) — the `CapabilityGate` allows them;
2. provisions `crm_contacts` (email PK-unique + full_name + company) and
   `crm_deals` **through the capability bus** (`ProvisionSchema`) — no host code;
3. emits `crm.ready` on the shared `EventBus`.

Result: two real tables appear in **CrudBuilder** you can CRUD immediately, and
the Modules page shows `crm` as Active with its capabilities + signature badge.
That is the entire manifest → runtime story in one module.

---

## 5. The catalog + demos (what you install at runtime)

The **catalog** (`catalog/*.json`) is a local stand-in for a remote registry
(the R capstone, slice 1 — DECISIONS §41). Each file is a manifest like any
other; `catalog_list` reads them and `catalog_install` copies one into
`module-manifests/`, rescans, and activates it. So "installing from the
catalog" == dropping a manifest into the discovered set.

Three demos ship today:

- `catalog/sample_widget.json` — minimal: one `widgets` table, a
  `refresh_interval` config field, `db_read`/`db_write`.
- `catalog/demo_tasks.json` — `tasks` table, `task.created` event, two config
  fields (`refresh_interval`, `default_priority`).
- `catalog/demo_notes.json` — `notes` table, and a `secret` config field
  (`api_key`) to show how secret config surfaces read-only in the App config
  panel.

Open **Catalog** (`/catalog`) or the **Catalog** tab in **Modules**: each card
now shows a *Provides* section (tables / events / capabilities / config keys)
so you see value before installing. Hit **Install** → the module appears in
**Modules** as Active; if it had a Rust impl (like `crm`), its tables show up in
CrudBuilder.

> Honest note: the three catalog demos are **manifest-only** (declarations) —
> they don't yet carry a Rust impl, so installing them registers the module and
> its schema *declaration* but doesn't auto-create DB tables. A real
> catalog module = manifest + a `CrmModule`-style Rust impl. The `crm` module is
> the template to copy.

---

## 6. Make your own demo in 2 minutes

1. Copy `catalog/sample_widget.json` to `catalog/my_demo.json`.
2. Change `id` + `name`, add a `tables` entry (e.g. `"my_things"`), maybe a
   `config_fields` entry.
3. Restart the app (or click **Rescan** on Modules). Your demo appears in the
   Catalog. Click **Install**.
4. To make it *provision* that table for real, add a `CrmModule`-style
   `EmbeddedModule` impl in `src-tauri/src/modules/mod.rs` that calls
   `ProvisionSchema` on `start()` (mirror `crm`). That's the convergence pilot
   pattern (CV2).

---

## 7. How this connects to RBAC (phase T)

Entitlements (`tools_ai`, `vault`, …) are the *unit of capability* that the
license tier gates. RBAC (§42) adds **roles** = named sets of entitlements, and
**actor → role** assignments, with `rbac_check(actor, feature)`. A module's
`config_fields`/`capabilities` describe *what it needs*; RBAC describes *who may
use it*. Together they're the access-control story: manifests declare need,
RBAC enforces use.

---

## 8. Source of truth

- Contract: `docs/modules/module-contract.md`
- System + lifecycle: `docs/modules/module-system.md`
- Signing + capability gate: `docs/modules/module-signing.md`
- Roadmap: `docs/ROADMAP.md` (R = catalog capstone + T = RBAC both shipped; next: R-cont remote registry, T-cont boundary enforcement, U, CV, EX)
- Code: `crates/modules/src/lib.rs` (manifest struct), `src-tauri/src/modules/mod.rs`
  (registry + `CrmModule`), `src-tauri/src/catalog.rs` (catalog IPC),
  `src-tauri/src/rbac/mod.rs` (RBAC engine).
