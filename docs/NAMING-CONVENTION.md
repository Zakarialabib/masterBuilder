# Master — Naming Convention (canonical)

> **Status:** adopted. **Scope:** every Rust crate, IPC command, module manifest,
> database object, event, TypeScript module, and SDK artifact in Master — and the
> two sibling apps used as read-only reference patterns, **smeMaster** and **Simple-Signage**.
>
> This document is the single source of truth for _how things are named_. It was
> synthesized from the live code of all three repositories and resolves the three
> real naming conflicts found between them (see §14). Where code already disagrees
> with this doc, **the code wins until it is refactored**; the doc states the target
> and the conflicts are logged so the cleanup is tracked.

---

## 1. Principles

1. **One identifier, one rule.** A module id is `snake_case` everywhere it appears
   (file name, manifest `id`, Rust module, ToolRegistry key, capability scope). No
   translation table between layers.
2. **The manifest is the contract.** `module-manifests/<id>.json` is parsed by
   `master_modules::ModuleManifest::from_json` and is the only source of truth for a
   module's id, tables, events, config, and capabilities.
3. **snake_case is the system default.** Rust, the DB, IPC, and manifests all use
   `snake_case`. The _only_ places that use another case are explicitly called out:
   TypeScript React files (`PascalCase.tsx`), and reverse-DNS SDK source ids
   (`com.vendor.feed`).
4. **Namespaces prevent collisions.** Tables are prefixed by module
   (`crm_contacts`); events are dotted (`contact.created`); DB migrations carry a
   domain prefix/suffix; SDK sources use reverse-DNS.
5. **No `tbl_` / `t_` prefixes.** Tables are bare `snake_case` plurals. The module
   prefix _is_ the namespace.
6. **Booleans and timestamps are predictable.** `is_*` / `enabled` for flags;
   `created_at` / `updated_at` / `deleted_at` for time; `INTEGER` unix-epoch or
   ISO-8601 string, never mixed within one module.
7. **Enums serialize to lowercase / snake_case.** `#[serde(rename_all = "lowercase")]`
   for status-like enums; `#[serde(rename_all = "snake_case")]` for capability-like
   enums; DTOs use `rename_all = "camelCase"` at the IPC boundary only.

---

## 2. Module identity

| Element                      | Convention                   | Example                       | Notes                                 |
| ---------------------------- | ---------------------------- | ----------------------------- | ------------------------------------- |
| Manifest file                | `module-manifests/<id>.json` | `crm.json`                    | 69 manifests today, all `snake_case`. |
| Manifest `id`                | `snake_case`                 | `crm`, `camera`, `accounting` | **Must equal the file stem.**         |
| Human `name`                 | `Title Case`                 | `"CRM"`                       | Display only.                         |
| ToolRegistry key (smeMaster) | `snake_case` == module id    | `crm`                         | One id, reused as the tool id.        |
| Rust crate module            | `snake_case`                 | `crate::modules::crm`         | Mirrors the id.                       |

**Decision — module id case = `snake_case`.**
All 69 Master manifests, both siblings' live code, and Master's own SDK
(`crates/modules/src/lib.rs` `ModuleManifest.id: String`) use `snake_case`. The only
dissent is a prose comment in `docs/MODULE-SYSTEM.md` ("unique, kebab-case") and
Simple-Signage's _unimplemented_ `modularized.md` spec. The doc comment is wrong and
is being corrected (see §14 / TODO NC-1). Do **not** introduce kebab-case module ids.

---

## 3. Database objects

| Object      | Convention                                                     | Example                                       |
| ----------- | -------------------------------------------------------------- | --------------------------------------------- |
| Table       | `snake_case` plural, **module-prefixed**                       | `crm_contacts`, `crm_deals`, `playlist_items` |
| Column      | `snake_case`                                                   | `first_name`, `sent_at`                       |
| Primary key | `id` (`TEXT` UUID _or_ `INTEGER` autoincrement)                | `id`                                          |
| Foreign key | `<table_singular>_id`                                          | `contact_id`, `playlist_id`                   |
| JSON blob   | `<thing>_json` (smeMaster) / `metadata` / `elements` (signage) | `config_json`, `metadata`                     |
| Boolean     | `is_*` or `enabled` (stored `0`/`1` or bool)                   | `is_active`, `enabled`                        |
| Created     | `created_at`                                                   | `INTEGER` unixepoch or ISO-8601               |
| Updated     | `updated_at`                                                   | same                                          |
| Soft-delete | `deleted_at` (nullable)                                        | `NULL` = live                                 |
| Pivot table | `<EntityA><EntityB>` or `<Entity>Pivot`                        | `ContactTag`, `UserRolePivot`                 |
| KV config   | `config_key` / `config_value`                                  | signage `config` table                        |

**Reserved words** (denied at the DDL boundary in
`src-tauri/src/db/dynamic.rs`): `ORDER`, `GROUP`, `BY`, `LIMIT`, `OFFSET`, `AND`,
`OR`, `NOT`, `NULL`. Identifiers are also allow-listed (no injection).

**Cross-app DB** (phase O): the shared store is `modules.db`; schema-version tracking
tables are `_schema_version` + `_migrations_applied` (leading underscore = framework
owned, never a module table).

---

## 4. IPC commands

- **Case:** `snake_case`. Master exposes ~tens of commands via `generate_handler![]`
  (signage uses 267).
- **DB CRUD verbs:** `db_<verb>_<noun>` — `db_create_table`, `db_select`,
  `db_insert`, `db_update`, `db_delete`, `db_query`, `db_describe_table`,
  `db_import_file`.
- **Domain actions:** `<domain>_<verb>` — e.g. `imap_fetch_messages`,
  `module_ensure_active`, `modules_list`, `module_status`,
  `automation_rule_list`, `model_list`.
- **Frontend contract:** `src/bindings/internal.ts` is **hand-maintained** (no
  codegen). Command names there must match the `#[tauri::command]` fns exactly.
- **Single event channel** (smeMaster): `"core-event"`; events inside are
  `domain:action` (`contact:updated`, `sync:*`). Master's in-process `EventBus`
  mirrors this with dotted `domain.action` names (§5).

---

## 5. Events

- **Name shape:** `domain.event` (dotted, `snake_case` segments). Examples from live
  manifests: `crm.ready`, `contact.created`, `db:change`. Both `domain.event` and
  `domain:event` appear in the wild — **Master standardizes on `.` (dot)** for
  manifest-declared events (`ModuleEvent.name`) and keeps `:` only for the
  Tauri `listen()` transport namespace if needed.
- **Direction:** `publishes` / `subscribes` / `both`
  (`EventDirection`, lowercase). A module declares `events: [{ "name": "contact.created",
"direction": "publishes" }]`.
- **Canonical registry:** there must be exactly **one** event-name registry
  (`MasterEventMap`) referenced by docs and CI. Simple-Signage references a
  `src/types/tauri-events.ts` (`TauriEventMap`) that does not exist — see §14 / TODO
  NC-3. Master establishes `crates/modules/src/…` + `src/lib/events.ts` as the
  canonical map.
- **Cross-cutting handlers** (phase S): `EventHandler` trait fanned out by `EventBus`
  to webhooks + automation + audit, without touching any `emit` site.

---

## 6. Manifest sub-objects (serde shapes — code-verified)

| Field / enum               | Serialized form                           | Example                                                                                                                                                                   |
| -------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ModuleClassification`     | lowercase                                 | `infrastructure`, `optional`, `app`                                                                                                                                       |
| `ModuleMode`               | lowercase                                 | `embedded`, `sidecar`, `standalone`                                                                                                                                       |
| `EventDirection`           | lowercase                                 | `publishes`, `subscribes`, `both`                                                                                                                                         |
| `ModuleStatus`             | lowercase                                 | `registered`, `starting`, `active`, `stopping`, `stopped`, `failed`                                                                                                       |
| `Capability`               | snake_case                                | `schema_provision`, `db_read`, `db_write`, `config_read`, `config_write`, `emit`, `entitlement`, `network_fetch`, `filesystem_read`, `filesystem_write`, `module_request` |
| `Capability::All`          | `"*"`                                     | wildcard (infrastructure/core only)                                                                                                                                       |
| `feature_flags` (manifest) | snake_case array                          | `["enable_crm"]`                                                                                                                                                          |
| `tool_types` (manifest)    | snake_case array                          | `["crm"]`                                                                                                                                                                 |
| `config_fields[].key`      | snake_case                                | `imap_host`                                                                                                                                                               |
| `config_fields[].type`     | `string\|number\|boolean\|select\|secret` | —                                                                                                                                                                         |

> The manifest's `capabilities` array is **snake_case** (verified `crm.json` →
> `["schema_provision","db_read","db_write","emit","entitlement"]`). This matches the
> Rust `#[serde(rename_all = "snake_case")]` `Capability` enum — keep them in lockstep.

---

## 7. Rust conventions (`src-tauri`, `crates/*`)

| Element               | Convention                                         | Example                                |
| --------------------- | -------------------------------------------------- | -------------------------------------- |
| Crate                 | `kebab-case` (Cargo) → `snake_case` path           | `master-modules` → `master_modules`    |
| Module / file         | `snake_case`                                       | `db/dynamic.rs`, `modules/mod.rs`      |
| Type / struct / trait | `PascalCase`                                       | `ModuleManifest`, `Module`, `EventBus` |
| Enum                  | `PascalCase`, `rename_all` as needed               | `Capability`, `ModuleStatus`           |
| Function / method     | `snake_case`                                       | `module_ensure_active`, `next_state`   |
| DTO (request)         | `PascalCase` + `Request`, `rename_all="camelCase"` | `QueryRequest`, `DbInsert`             |
| Error enum            | `PascalCase` + `thiserror`                         | `ModuleSdkError`                       |
| Constants             | `SCREAMING_SNAKE_CASE`                             | `MANIFEST_VERSION`                     |

Sidecar wire format: one JSON `ModuleRequest` per line → one JSON `ModuleResponse`
per line (JSON-lines over stdio). Variants are `PascalCase` Rust enums serialized
with their default (variant-name) casing unless overridden.

---

## 8. TypeScript / React conventions (`src`, `sdk`)

| Element                   | Convention                      | Example                                     |
| ------------------------- | ------------------------------- | ------------------------------------------- |
| Feature folder            | `src/features/<feature>/`       | `src/features/crm/`                         |
| Component file            | `PascalCase.tsx`                | `CrudBuilder.tsx`, `BlockEditor.tsx`        |
| Route file                | `PascalCase.tsx` (lowercase ok) | `src/routes/DatabaseStudio.tsx`             |
| Hook                      | `useX` (camelCase)              | `useDatabase`, `useModels`, `useAutomation` |
| Store                     | `<domain>Store.ts` (Zustand)    | `useUi`, `notifications`                    |
| Constants                 | `camelCase.ts`                  | `themeTokens.ts`                            |
| SDK source id             | **reverse-DNS**                 | `com.signagemaster.cctv` (archived: `com.signsync.cctv`) |
| Feature flag (config key) | `kebab-case` id as string       | `"enable-crm"` (smeMaster) — see §14 NC-2   |
| License tier (config)     | `free\|basic\|pro\|enterprise`  | smeMaster                                   |
| Entitlement key           | `snake_case`                    | `email_sync`, `basic_crm`                   |

> Signage uses `src/core/**` (no UI imports) + `src/components/<feature>/` +
> `src/pages/` and a **hexagonal** boundary: `*Port` interfaces + `*TauriAdapter`
> classes, zero direct `invoke()` in hooks. Master mirrors the same ports/adapters
> seam so `useDatabase` never calls `invoke()` directly.

- **Schema-driven forms:** the form engine's `FieldType` (`src/components/data/validation.ts`)
  includes `repeatable` — a list of sub-records each described by a nested `FieldSchema[]`
  (used for invoice line items and a module's `config_fields`). Generate scaffolding with
  `npm run make` (`make:module|model|event|table|page|component`).

---

## 9. SDK — `signage-source-sdk`

- **Source id:** reverse-DNS, lowercase dots — `com.<vendor>.<feed>`
  (e.g. `com.signagemaster.cctv` — archived: `com.signsync.cctv`). Verified in `schema.ts` / `types.ts`.
- **Manifest:** `ChannelSourceManifest { id, name, version, provides, feeds, … }`
  validated by a zod `channelSourceManifestSchema` (`superRefine` enforces every
  feed's `kind` is in `provides`).
- **Feed kinds:** lower-case tokens — `video | audio | image | live | rss | weather |
web | playlist`.
- **Authoring:** `define.ts` builder + `serve.ts` dev manifest server (`serveManifest`).

---

## 10. Migrations

| Aspect                  | Convention                                | Example                            |
| ----------------------- | ----------------------------------------- | ---------------------------------- |
| File (Master/smeMaster) | `NNN_<domain>.sql` ordered array          | `005_ai.sql`, `0001_init.sql`      |
| File (Simple-Signage)   | `<YYYYMMDDHHMMSS>_<snake>.sql` (sqlx)     | `20260509120000_add_playlists.sql` |
| Runner (Master)         | `run_migrations(&pool)` at boot           | `src-tauri/src/db/migrations/`     |
| Tracking                | `_schema_version` + `_migrations_applied` | framework tables                   |
| Frontend import (V1)    | dropzone reuses `run_migrations` executor | `.sql` / `.db` / `.json`           |

> smeMaster moved migrations to Rust (`migrations.ts` is now a no-op stub). Signage
> uses **sqlx** timestamped files. Master standardizes on the simple `NNN_domain.sql`
> ordered array (deterministic, review-friendly) and reserves the timestamped form
> for any future sqlx adoption.

---

## 11. Licensing & entitlements

- **Tiers:** `free | basic | pro | enterprise` (single `LicenseTier` def in
  `src/bindings/internal.ts`) — **one** definition only
  (see §14 / TODO NC-2; signage currently duplicates `LicenseTier` in two files).
- **Entitlement key:** `snake_case` (`email_sync`, `basic_crm`).
- **Feature flag:** `snake_case` in signage (`EnableCctv` → `enable_cctv`, 27 flags,
  grouped by category); smeMaster config uses `kebab-case` id strings
  (`enable-crm`). **Master standard:** manifest `feature_flags` are `snake_case`
  (`enable_crm`) to match `Capability` and the Rust `rename_all = "snake_case"`
  world; the UI may render them however it likes.
- **Signing (phase Q):** Ed25519 over canonical manifest bytes; `signature`
  object `{ key_id, signature }`; unsigned → quarantined at scan.

---

## 12. Cross-app reference map

Master is the **canonical reference**. The `module-manifests/` directory draws from
smeMaster + Simple-Signage features (sibling repos are read-only reference; Master is the
source of truth), already carrying `feature_flags` / `tool_types` / `active_suite`.
Naming aligns with the siblings as reference; the `master_modules` crate is Master's
single source of truth.

| Concept       | smeMaster                 | Simple-Signage                 | Master (canonical)                       |
| ------------- | ------------------------- | ------------------------------ | ---------------------------------------- |
| Module id     | `snake_case`              | `snake_case` (live)            | `snake_case`                             |
| Tables        | `snake_case` plural       | `snake_case` plural            | `snake_case` plural + module prefix      |
| IPC           | `snake_case` `db_<v>_<n>` | `snake_case` 242 cmds          | `snake_case`                             |
| Events        | `domain:action`           | `db:show:saved` (Tauri)        | `domain.event` (manifest)                |
| License tier  | `free/prof/ent`           | Basic/Pro/Ent (+Trial/Expired) | `free/basic/pro/enterprise` (single def) |
| SDK source id | —                         | reverse-DNS                    | reverse-DNS                              |
| Migrations    | `NNN_domain.sql` (Rust)   | `<ts>_<snake>.sql` (sqlx)      | `NNN_domain.sql`                         |

---

## 13. Enforcement (recommended)

1. **CI lint** (`cargo test` + a tiny `scripts/check_naming` — **planned**, being added by governance task):
   - every `module-manifests/<id>.json` has `id == filename stem` and is `snake_case`;
   - every capability/feature_flag/table name matches its regex;
   - `internal.ts` command names match `#[tauri::command]` fns.
2. **Schema test:** `ModuleManifest::from_json` already rejects unknown `manifest_version`;
   add a test asserting `capabilities` round-trip through `rename_all = "snake_case"`.
3. **Event registry test:** assert every `ModuleEvent.name` in `module-manifests/`
   exists in the canonical `MasterEventMap`.

---

## 14. Conflict resolution log

| #    | Conflict                                                                     | Found in                                                                                               | Resolution                                                                                                     | TODO                                                             |
| ---- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| NC-1 | Module id case: `kebab-case` (doc) vs `snake_case` (code)                    | `docs/MODULE-SYSTEM.md` comment vs 69 manifests + both siblings                                        | **snake_case** is canonical (code-verified everywhere)                                                         | **RESOLVED** — comment already corrected (now says `snake_case`) |
| NC-2 | `LicenseTier` defined twice with different variants                          | signage `config/feature_flags.rs` (Basic/Pro/Ent) vs `licensing_tier.rs` (Basic/Pro/Ent/Trial/Expired) | Pick **one** def: `free\|professional\|enterprise` (+ optional `trial`/`expired` as billing states, not tiers) | consolidate to a single `LicenseTier`                            |
| NC-3 | Canonical event registry `TauriEventMap` referenced but file missing         | signage `src/types/tauri-events.ts` (referenced by docs/CI)                                            | Create `src/lib/events.ts` (`MasterEventMap`) as the single registry; update references                        | **IN PROGRESS** — being added by governance task                 |
| NC-4 | Feature flag case: `snake_case` (signage) vs `kebab-case` (smeMaster config) | both siblings                                                                                          | Manifest `feature_flags` = `snake_case` (`enable_crm`)                                                         | n/a (Master standard set in §11)                                 |
| NC-5 | Module id case in signage `modularized.md` spec says kebab                   | signage `modularized.md`                                                                               | defers to live code: `snake_case`                                                                              | n/a (spec is aspirational)                                       |

---

## 15. Quick checklist (copy into a PR)

- [ ] Module manifest file = `module-manifests/<snake_case_id>.json`, `id` matches stem.
- [ ] Tables: `snake_case` plural, `<module>_`-prefixed, FK `<singular>_id`.
- [ ] No `tbl_`/`t_` prefixes; no SQL reserved words as identifiers.
- [ ] IPC commands `snake_case`; DB verbs `db_<verb>_<noun>`; match `internal.ts`.
- [ ] Manifest events `domain.event`, declared in `events[]` with a direction.
- [ ] `capabilities` / `feature_flags` are `snake_case`; match `Capability` enum.
- [ ] Rust types `PascalCase`; fns `snake_case`; DTOs `rename_all="camelCase"`.
- [ ] TS components `PascalCase.tsx`; hooks `useX`; SDK source id reverse-DNS.
- [ ] Migrations `NNN_domain.sql`; tracked in `_schema_version` / `_migrations_applied`.
- [ ] License tier from the single `LicenseTier` definition; entitlements `snake_case`.
