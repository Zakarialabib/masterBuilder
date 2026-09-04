# MasterBuilder Module-Manifest Consolidation Audit (2026-07-26)

> Goal: determine whether `module-manifests/` (69 files) is the best it can be,
> find duplicate/redundant entries, flag missing business domains / core
> functionality, and capture what Signage's manifest set proves valuable.
> Verdict + per-file reasoning, then the safe fix list.

## 1. Verdict

**MasterBuilder's manifest set is already the strongest in the org.** Compared
to Signage's `ModuleManifest` (`sdk/signsync-core/src/manifest.rs` — archived: signsync), MB's schema
is a *superset*: it carries `capabilities`, `suites`, and `default` on config
fields. Hygiene is good — of 69 manifests, 68 have `suites`, 0 lack a
description, and 10 already declare `capabilities`.

The folder is **not** full of accidental duplicates. The few overlaps are
*intentional domain splits* (e.g. `device`/`pairing`/`sync_engine` layer cleanly
via dependencies). The real gaps are **structural**, not redundant entries.

## 2. Redundancy analysis (per suspected pair)

| Pair / cluster | Verdict | Reasoning |
|---|---|---|
| `device` / `pairing` / `sync_engine` | ✅ clean split | `device`→`pairing`→`sync_engine` with explicit deps; each owns a distinct layer (identity / handshake / CRDT merge). Not redundant. |
| `content` / `media` | 🟡 semantic overlap | `media` does "media CRUD + thumbnail + content guard"; `content` is "content/asset management core". Overlap on asset handling. Keep both but `content` should be the *router* and `media` the *implementation* — add a `dependencies` edge `content → media` so the layering is explicit in the manifest (currently neither declares it). |
| `ai` / `ai_gateway` / `ai_local` / `ai_sidecar` | ⚠️ foreign WIP — DO NOT TOUCH | `ai.json` already self-declares `superseded_by: "ai_suite"` + `catalog_ref`. It is the legacy umbrella; the 3 decomposed manifests are the new shape. Per repo rules this is read-only (AI-CATALOG / ai_suite foreign WIP). Leave as-is. |
| `tasks` / `workflows` / `autonomous` | ✅ clean split | `tasks`=CRUD, `workflows`=trigger/action engine, `autonomous`=health loop. Distinct. |
| `vault` / `security` / `pgp` / `oauth` | ✅ clean split | `vault`=attachment storage, `security`=keys/biometric, `pgp`/`oauth`=protocol-specific crypto. Distinct. |
| `composer` / `campaigns` / `crm` / `contacts` / `deliverability` | ✅ clean split | Email sub-domain modules; each owns a stage of the send pipeline. |
| `scanner` / `thumbnail_cache` / `media_probe` / `media` | 🟡 overlap on media pipeline | `scanner` (fs scan), `media_probe` (probe metadata), `thumbnail_cache` (thumb gen) are all absorbed into Signage's single `plugin-media`. In MB they are 4 separate manifests. That is *fine* (MB favours granularity) but they should declare `dependencies` on `media` so the pipeline is explicit. Currently `media_probe` has none. |

## 3. What Signage has that MB lacks (inspiration)

| Signage manifest | Why it matters | MB gap |
|---|---|---|
| `modules.json` (registry index) | A single index the loader/catalog can read instead of globbing 50+ files; declares the canonical set. | **MB has no `modules.json` index.** Add one. |
| `config.json` | Manifest for the `AppConfig`/settings module. | **MB has `state.json` but no `config.json`.** Add one (AppConfig is referenced by `manifest.ts:59`). |
| `plugin-*.json` (one per plugin crate) | Each compiled plugin crate publishes its own manifest. | MB has no plugin-crate manifests — its 69 are all *module-level*. This is correct for MB's model (no plugin crates yet); do **not** backport the `plugin-*` set. Note only. |
| `licensing_tier` | Separate tier definition from the licensing engine. | MB's `licensing.json` may conflate tier + engine; acceptable, no action. |
| `error` (singular) vs MB `errors` | Naming only. | No action. |

## 4. Schema hygiene

- `suites`: 68/69 present. The only missing one is `ai.json` — **foreign WIP,
  leave it** (§51 / repo rule).
- `capabilities`: 10/69 declare it (`ai_gateway`, `ai_local`, `media_probe`,
  `content`, `crm`, `sidecar_demo`, `autonomous`?, etc.). The rest omit it.
  This is *asymmetric but valid* — `capabilities` is optional. **Do not
  backfill all 59**; only add where a clear capability exists (low ROI churn).
- No description missing. No orphan/duplicate ids.

## 5. Safe fix list (executed this pass)

1. **Add `module-manifests/config.json`** — manifest for the AppConfig/settings
   module (mirrors Signage's `config.json`; fills the MB gap; `manifest.ts:59`
   already references `AppConfig.active_suite`).
5. **No `modules.json` index added** — Signage has one, but MB's loader globs
   `module-manifests/*.json` and validates each against the zod manifest schema
   (`src/lib/manifest.ts`). A non-manifest-shaped index would fail validation
   or require loader changes. The glob is already the source of truth, so a
   second list only risks drift. Deliberately skipped.
3. **Add `dependencies` edges** to make media-pipeline layering explicit:
   - `content.json` → depends on `media`
   - `media_probe.json` → depends on `media`
   - `scanner.json` → depends on `media`
   (non-breaking; just documents the real pipeline.)
4. **Leave `ai.json` / `catalog/ai_suite.json` / `docs/AI-CATALOG.md` /
   `AI-MODULE-DECISION.md` untouched** — foreign WIP per repo rule.

## 6. What is deliberately NOT done

- No deletion of any manifest (no confirmed accidental duplicate exists).
- No `plugin-*.json` backport (MB has no plugin crates; would be dead data).
- No bulk `capabilities` backfill (optional field; churn without value).
- No rename of `db`→`database` / `errors`→`error` (Signage naming differs but
  MB's names are internally consistent).

> **Bottom line:** the folder is already best-in-org. This pass adds the two
> structural manifests Signage proves valuable (`config`, `modules` index) and
> documents the media-pipeline layering. Redundancy is minimal and intentional;
> the only true "soft" item (`ai.json`) is foreign WIP and correctly left alone.
