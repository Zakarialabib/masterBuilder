# Module-Manifest 3-Way Consolidation Worksheet

_Generated 2026-07-26 by analyze_manifests.py (read-only inventory)._

> **DECISIONS §51 note:** The Simple-Signage and smeMaster manifests are treated as
> **data-shape inspiration only**. Any field or module adopted from them is to be
> **rewritten in Master's manifest convention** (see `crates/modules/src/lib.rs`
> `ModuleManifest` + `src/lib/manifest.ts` zod schema). Reference repos are READ-ONLY.

## Repos scanned

| Repo | Path | Manifests |
|------|------|-----------|
| master  | `C:\laragon\www\masterbuilder\module-manifests` | 69 |
| signage | `C:\laragon\www\Simple-Signage\module-manifests` | 41 |
| sme     | `C:\laragon\www\smeMaster\module-manifests` | 43 |

- Total unique ids across 3 repos: **78**
- Present in all 3: **9** → `ai, android, commands, events, export, licensing, orchestrator, security, update_tracker`
- master-only: **4** → `channel, notes, sidecar_demo, updater`
- signage-only: **15** → `ai_gateway, ai_local, ai_sidecar, async_utils, channels, config, content, database, licensing_tier, media_probe, modules, scanner, sync, thumbnail_cache, utility`
- sme-only: **0** (none — every sme id also exists in master)

## a. Field-dialect table (union of ALL JSON keys)

`SCHEMA` column = supported by Master's code schema (lib.rs struct + manifest.ts zod).

| key | master | signage | sme | SCHEMA |
|-----|:------:|:-------:|:---:|--------|
| `always_active` | ✓ | ✓ | ✓ | MASTER-OK |
| `architecture` | ✓ | · | · | MASTER-OK |
| `capabilities` | ✓ | · | · | MASTER-OK |
| `catalog_ref` | ✓ | · | · | **FOREIGN** |
| `classification` | ✓ | ✓ | ✓ | MASTER-OK |
| `config_fields` | ✓ | ✓ | ✓ | MASTER-OK |
| `dependencies` | ✓ | ✓ | ✓ | MASTER-OK |
| `description` | ✓ | ✓ | ✓ | MASTER-OK |
| `doc_ref` | ✓ | · | · | **FOREIGN** |
| `events` | ✓ | ✓ | ✓ | MASTER-OK |
| `events_io` | ✓ | · | · | MASTER-OK |
| `feature_flags` | ✓ | ✓ | ✓ | **FOREIGN** |
| `id` | ✓ | ✓ | ✓ | MASTER-OK |
| `manifest_version` | ✓ | ✓ | ✓ | MASTER-OK |
| `mode` | ✓ | · | · | MASTER-OK |
| `name` | ✓ | ✓ | ✓ | MASTER-OK |
| `protocol_version` | ✓ | · | · | MASTER-OK |
| `signature` | ✓ | · | · | MASTER-OK |
| `superseded_by` | ✓ | · | · | **FOREIGN** |
| `tables` | ✓ | ✓ | ✓ | MASTER-OK |
| `tool_types` | ✓ | ✓ | ✓ | **FOREIGN** |
| `version` | ✓ | ✓ | ✓ | MASTER-OK |

**Dialect surprises:**
- ✅ **RESOLVED (schema superset, 2026-07-26):** `feature_flags` and `tool_types`
  are now first-class optional fields in `ModuleManifest` (serde) and
  `moduleManifestSchema` (zod), plus a new `suites: string[]` field
  (which app suites a module serves — aligns with `AppConfig.active_suite`).
  All three default to empty, are skipped when empty on serialization, and are
  surfaced on `ModuleInfo`. `catalog_ref`/`doc_ref`/`superseded_by` were
  deliberately NOT promoted (signage-only catalog metadata, out of scope).
  A validate-all test (`master-modules` `all_repo_manifests_parse`) now parses
  every `module-manifests/*.json`; it caught and fixed `sidecar_demo.json`
  (invalid capability `log_emit` → `emit`). See docs/modules/module-contract.md §7.
- `feature_flags` and `tool_types` appear in **all three** repos' JSON — including
  Master's own manifest files — **but are NOT declared** in Master's code schema
  (`ModuleManifest` struct / `moduleManifestSchema` zod). They are silently dropped on
  deserialization. Decide: promote to schema, or strip from Master manifests.
- Signage adds `catalog_ref`, `doc_ref`, `superseded_by` — pure catalog/doc metadata,
  foreign to Master; drop or map to external docs.
- Master-exclusive real schema keys: `architecture`, `capabilities`, `mode`,
  `events_io`, `protocol_version`, `signature` — Master is the most expressive dialect.
- Note: `dependencies` (Master, objects w/ reason+required) vs `depends_on`
  (zod alias, string array). Signage/sme use `dependencies` array shape.

## b. ID matrix + richest source

RICHEST = repo whose version has the most content (desc len + weighted counts of
config_fields·3, tables·2, events·2, dependencies, capabilities).

| id | master | signage | sme | RICHEST | recommendation |
|----|:------:|:-------:|:---:|---------|----------------|
| `accounting` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `ai` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `ai_gateway` | · | ✓ | · | signage | **ADD** — AI provider routing layer — useful for both signage & sme AI features |
| `ai_local` | · | ✓ | · | signage | **ADD** — on-device/local model runtime — cross-scenario offline AI |
| `ai_sidecar` | · | ✓ | · | signage | **ADD** — out-of-process AI sidecar — matches Master sidecar mode, broadly useful |
| `android` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `assets` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `async_utils` | · | ✓ | · | signage | **SKIP** — internal async helper — library concern, not a user module |
| `auto_launch` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `autonomous` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `background` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `bootstrap` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `calendar` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `camera` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `campaigns` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `channel` | ✓ | · | · | master | **KEEP** — master version already richest / sufficient |
| `channels` | · | ✓ | · | signage | **SKIP** — near-duplicate of master 'channel' |
| `commands` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `compliance` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `composer` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `config` | · | ✓ | · | signage | **SKIP** — near-duplicate of master '(master has no 'config'; maps to per-module config_fields)' |
| `contacts` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `content` | · | ✓ | · | signage | **ADD** — content/asset management core — central to signage, reusable by sme |
| `crm` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `data_cache` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `database` | · | ✓ | · | signage | **SKIP** — near-duplicate of master 'db' |
| `db` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `deliverability` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `device` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `display` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `dns` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `drivers` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `error` | · | ✓ | ✓ | sme | **ADD** — missing from master, plausibly cross-scenario |
| `error_reporter` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `errors` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `events` | ✓ | ✓ | ✓ | master | **ENRICH** — sme version near-parity — review for unique fields to merge |
| `export` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `hardware` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `imap` | ✓ | · | ✓ | master | **ENRICH** — sme version near-parity — review for unique fields to merge |
| `invoicing` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `jmap` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `licensing` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `licensing_tier` | · | ✓ | · | signage | **SKIP** — near-duplicate of master 'licensing' |
| `logging` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `media` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `media_probe` | · | ✓ | · | signage | **ADD** — media metadata/ffprobe inspection — needed wherever media is handled |
| `microsoft_graph` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `mobile` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `modules` | · | ✓ | · | signage | **SKIP** — module-registry meta-module — Master handles this in host, not a manifest |
| `native_events` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `network` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `notes` | ✓ | · | · | master | **KEEP** — master version already richest / sufficient |
| `notifications` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `oauth` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `orchestrator` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `pairing` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `pgp` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `platform` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `playlist` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `pos` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `scanner` | · | ✓ | · | signage | **ADD** — device/network scanner — provisioning aid for both |
| `scheduler` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `security` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `sidecar_demo` | ✓ | · | · | master | **KEEP** — master version already richest / sufficient |
| `smtp` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `state` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `sync` | · | ✓ | · | signage | **SKIP** — near-duplicate of master 'sync_engine' |
| `sync_engine` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `tasks` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `thumbnail_cache` | · | ✓ | · | signage | **ADD** — thumbnail generation+cache — signage-critical, sme doc previews |
| `tray` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `update_tracker` | ✓ | ✓ | ✓ | master | **KEEP** — master version already richest / sufficient |
| `updater` | ✓ | · | · | master | **KEEP** — master version already richest / sufficient |
| `utility` | · | ✓ | · | signage | **SKIP** — grab-bag utility — too vague, app-specific noise |
| `vault` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |
| `vision` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `window` | ✓ | ✓ | · | master | **KEEP** — master version already richest / sufficient |
| `workflows` | ✓ | · | ✓ | master | **KEEP** — master version already richest / sufficient |

## c. Duplicate / near-duplicate ids

Detected by id string similarity (≥0.72) or singular/plural/substring overlap.

| id A | id B | ratio | note |
|------|------|:-----:|------|
| `async_utils` | `sync` | 0.53 | review for overlap |
| `channel` | `channels` | 0.93 | plural collision — collapse signage `channels` into master `channel` |
| `error` | `error_reporter` | 0.53 | distinct: `error` domain vs `error_reporter` transport |
| `error` | `errors` | 0.91 | singular/plural — master has `errors`, sme+signage have `error`; unify on `errors` |
| `events` | `native_events` | 0.63 | `native_events` = OS-level event bridge, distinct from `events` |
| `imap` | `jmap` | 0.75 | distinct protocols, NOT a dup (keep both) |
| `licensing` | `licensing_tier` | 0.78 | signage `licensing_tier` is a sub-facet of master `licensing` |
| `media` | `media_probe` | 0.62 | `media_probe` is a real distinct capability, not a dup |

## d. Recommendation totals

| verdict | count | meaning |
|---------|:-----:|---------|
| KEEP   | 60 | master version fine as-is |
| ENRICH | 2 | merge richer fields from named repo into master |
| ADD    | 8 | missing from master, valuable for signage+sme |
| SKIP   | 8 | app-specific noise / near-duplicate |

## e. Proposed batches (ENRICH + ADD, max 15 each, infra-first)

Total actionable manifests: 10 (2 ENRICH + 8 ADD).

### Batch 1

- `ai_gateway` — **ADD** — AI provider routing layer — useful for both signage & sme AI features
- `ai_local` — **ADD** — on-device/local model runtime — cross-scenario offline AI
- `ai_sidecar` — **ADD** — out-of-process AI sidecar — matches Master sidecar mode, broadly useful
- `error` — **ADD** — missing from master, plausibly cross-scenario
- `events` — **ENRICH** — sme version near-parity — review for unique fields to merge
- `media_probe` — **ADD** — media metadata/ffprobe inspection — needed wherever media is handled
- `scanner` — **ADD** — device/network scanner — provisioning aid for both
- `thumbnail_cache` — **ADD** — thumbnail generation+cache — signage-critical, sme doc previews
- `content` — **ADD** — content/asset management core — central to signage, reusable by sme
- `imap` — **ENRICH** — sme version near-parity — review for unique fields to merge

### Batch 1 — EXECUTED (2026-07-26, Loop 2)

Result: master manifest count **62 → 69** (7 new files added; `error` unified into
`errors` rather than added; 2 enriched; suites-tagging sweep applied to all other
non-`ai` manifests). All gates green: `master-modules` 23 tests (incl.
`all_repo_manifests_parse`), `master --test registry` 5, `manifest.test.ts` 8/8,
`tsc --noEmit` 0.

| id | outcome |
|----|---------|
| `ai_gateway` | **ADDED** — new manifest, `optional`, suites `["signage","sme"]`, caps network_fetch/config_read/emit, `enable_ai` flag; no `ai` dep (signage original had none). |
| `ai_local` | **ADDED** — new manifest, `optional`, suites `["signage","sme"]`, on-device ONNX, caps filesystem_read/config_read/emit; no `ai` dep. |
| `ai_sidecar` | **ADDED** — new manifest, `optional`, `mode:"sidecar"` + `architecture:"sidecar"` + `protocol_version:1`, suites `["signage","sme"]`; no `ai` dep. |
| `error` | **DECISION: NOT ADDED** — per §c dup table (`error`/`errors` ratio 0.91), unified on master's existing `errors`. Enriched `errors.json` instead: the two `error.json` sources (sme/signage) carried no unique config_fields/tables/events beyond what `errors` already has (SerializedError, error-code constants, bail! macro — all already documented in `errors` description); only additive change was adding suites `["signage","sme"]`. |
| `events` | **ENRICHED** — merged sme's unique events (`init:complete`, `init:ready`, `sync:*`, `push:*`, `core-event`) additively; kept all master content; added suites `["signage","sme"]`. |
| `media_probe` | **ADDED** — new manifest, `optional`, suites `["signage","sme"]`, cap filesystem_read. |
| `scanner` | **ADDED** — new manifest, `optional`, suites `["signage","sme"]`, caps filesystem_read/emit. |
| `thumbnail_cache` | **ADDED** — new manifest, `optional`, suites `["signage","sme"]`, caps filesystem_read/filesystem_write. |
| `content` | **ADDED** — new manifest, `optional`, suites `["signage","sme"]`, caps db_read/db_write/emit. |
| `imap` | **ENRICHED** — merged sme's `db`+`events` dependencies, `mail_*` shared table, and `sync:*` event additively; kept master's oauth/security/network deps and imap_sessions table; added suites `["sme"]`. |

Deviations: signage source manifests used `classification:"core"` (not a valid Master
classification: infrastructure/optional/app) → mapped all added modules to `optional`.
Foreign catalog keys (`catalog_ref`/`doc_ref`/`superseded_by`) not copied per DECISIONS §51.
Suites sweep tagged 58 other manifests (infra → both; signage/sme-domain by judgment).



_Source script: `analyze_manifests.py` / `analyze2.py` in repo root (temp analysis)._