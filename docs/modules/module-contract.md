# Module Contract

Modules are the portable units of Master. A module is described by a JSON manifest and
(optionally) a Rust implementation following the `master-modules` SDK. This contract is
stable so the same module design can be studied as a reference pattern (read-only) across
the **Simple-Signage** and **smeMaster** reference repos without being ported.

---

## 1. Manifest File

Location: `module-manifests/<id>.json`. The registry (`src-tauri/src/modules/mod.rs`)
scans this folder at boot.

### Schema (v1)

| Field               | Type           | Required | Notes                                                                                                                                                                                                                                                                                                                                                        |
| ------------------- | -------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                | string         | yes      | stable slug, unique                                                                                                                                                                                                                                                                                                                                          |
| `name`              | string         | yes      | human label                                                                                                                                                                                                                                                                                                                                                  |
| `manifest_version`  | integer        | no       | defaults to `1`; max supported `1`                                                                                                                                                                                                                                                                                                                           |
| `version`           | string         | no       | semver, default `0.1.0`                                                                                                                                                                                                                                                                                                                                      |
| `description`       | string         | no       |                                                                                                                                                                                                                                                                                                                                                              |
| `classification`    | enum           | no       | `infrastructure` \| `optional` \| `app`                                                                                                                                                                                                                                                                                                                      |
| `dependencies`      | Dependency[]   | no       | other module ids                                                                                                                                                                                                                                                                                                                                             |
| `tables`            | Table[]        | no       | owned DB tables (shared modules.db)                                                                                                                                                                                                                                                                                                                          |
| `events`            | Event[]        | no       | published/subscribed events                                                                                                                                                                                                                                                                                                                                  |
| `config_fields`     | ConfigField[]  | no       | user-configurable settings                                                                                                                                                                                                                                                                                                                                   |
| `always_active`     | boolean        | no       | if true, registry marks it `active` at scan                                                                                                                                                                                                                                                                                                                  |
| `capabilities`      | string[]       | no       | deny-by-default allowlist (Phase Q). Values: `schema_provision`, `db_read`, `db_write`, `config_read`, `config_write`, `emit`, `entitlement`, `network_fetch`, `filesystem_read`, `filesystem_write`, `module_request`, or `*` (grant-all, infra only). Parsed case-insensitively (`db_read`/`db-read`/`DbRead` all accepted); canonical form is snake_case. |
| `mode`              | enum           | no       | `embedded` (default, in-process) \| `sidecar` (separate `master-module-<id>` binary) \| `standalone`                                                                                                                                                                                                                                                         |
| `signature`         | object         | no       | `{ "key_id": "...", "signature": "..." }` Ed25519 signature over canonical bytes (Phase Q). Absent/unverifiable → quarantined when `enforce_manifest_signing` is on.                                                                                                                                                                                         |
| `component_library` | ComponentRef[] | no       | blueprints this module exposes for the builder's live component library (Phase B).                                                                                                                                                                                                                                                                           |

> **Extra keys are tolerated.** `ModuleManifest` has no `deny_unknown_fields`,
> so source manifests may carry additional keys (e.g. `feature_flags`,
> `tool_types`) — they are ignored, not rejected. This is what makes importing
> third-party / catalog manifests safe.

### Sub-types

```jsonc
Dependency   { "module": "db", "reason": "...", "required": true }
Table        { "name": "*", "description": "...", "shared": true }
Event        { "name": "db:change-tracker", "description": "...", "direction": "publishes" }
ConfigField  { "key":"tools_ai", "label":"AI Features", "type":"boolean",
               "required":false, "secret":false, "hint":"..." }
```

### Classification meaning

- `infrastructure` — always started at boot (db, logging, errors, config, auth, system, network, queue).
- `optional` — started on demand via feature flag or `ensure_active` (ai, rag, vault, deliverability).
- `app` — business modules (crm, signage, invoicing, campaigns, ...).

## 2. Rust-side Types (`crates/modules/src/lib.rs`)

The SDK defines (no Tauri deps, so it compiles in sidecars too):

- `ModuleManifest` — parse via `ModuleManifest::from_json(&bytes)` (validates version).
- `ModuleStatus` — `registered | starting | active | stopping | stopped | failed`
  (mirrors `modularized.md` §4.1 state machine).
- `ModuleClassification`, `ModuleMode` (`embedded | sidecar | standalone`),
  `ConfigField`, `ModuleTable`, `ModuleEvent`, `ModuleInfo`.
- `ModuleSdkError` — invalid manifest / unsupported version / not registered / inactive / not found.

## 3. Registry Behavior (current)

`ModuleRegistry`:

- `scan(dir)` — reads every `<id>.json`, parses, registers as `registered`
  (or `active` if `always_active`).
- `list()` — returns `ModuleInfo[]` (powers `/modules` UI + `useModules`).
- `status(id)` — returns current `ModuleStatus`.
- `ensure_active(id)` — returns `Ok` if `active`; `SubsystemInactive` if registered;
  `SubsystemNotFound` if unknown.

The **full lifecycle** (start/stop/retry, sidecar transport, cross-app sharing) is the
next phase and reuses this same `ModuleStatus` enum + manifest schema.

## 4. Catalog (what exists today)

`module-manifests/` contains 69 manifests across the three tiers. Representative:

Infrastructure: `db`, `errors`, `error_reporter`, `logging`, `state`, `bootstrap`,
`orchestrator`, `events`, `native_events`, `platform`, `device`, `hardware`, `android`,
`mobile`, `network` (note: `database`, `error`, `config`, `system`, `queue` are
cited in some older docs but are _(unverified — not present in current manifest set)_).

Optional: `ai`, `deliverability`, `oauth`, `licensing`, `compliance`, `pairing`,
`autonomous`, `background`, `auto_launch`, `data_cache` (note: `ai_gateway`,
`ai_local`, `rag`, `auth` are _(unverified — not present in current manifest set)_).

App suites: `crm`, `contacts`, `campaigns`, `calendar`, `invoicing`, `composer`,
`channel`, `playlist`, `display`, `media`, `camera`, `assets`, `export`, `dns`,
`imap`, `jmap`, `microsoft_graph`, `pgp`, `notifications`, `commands`, `drivers`.

These are **declarations**, not implementations. They define the contract and let the
registry/UI be exercised end-to-end before any Rust module code exists.

## 5. Adding a module (minimal)

1. Create `module-manifests/<id>.json` matching the schema above.
2. (Later) Implement the Rust module in `crates/modules/<id>/` using `master-modules` traits.
3. Register in `ModuleRegistry` lifecycle (next phase). No frontend changes needed — the
   `/modules` page and `useModules` hook already consume the `ModuleInfo` type.

## 6. v1 additive plugin fields (Gate 4, spec 11)

`MANIFEST_VERSION` stays **1** — these fields are additive and optional; every
pre-existing manifest still parses (Rust serde and the TS zod schema both
treat them as optional).

| Field | Type | Meaning |
| --- | --- | --- |
| `architecture` | `"embedded" \| "sidecar" \| "wasm" \| "frontend"` | Where the plugin's code executes. `wasm`/`frontend` are reserved for Gates 6/7. |
| `events_io` | `{ "emits": string[], "consumes": string[] }` | Explicit emitted/consumed event names. The legacy `events` array is unchanged and still valid. |
| `protocol_version` | positive integer | Sidecar/WASM protocol version the plugin speaks (see `SIDECAR_PROTOCOL_VERSION`). |

**Defaulting rule:** when `architecture` is absent, it is derived from the
existing `mode` field via `ModuleManifest::architecture()` —
`mode: "sidecar"` → `sidecar`; `mode: "embedded"` or `"standalone"` →
`embedded`. An explicit `architecture` always wins over the derived value.

The registry surfaces the effective `architecture` and `protocol_version` on
`ModuleInfo` (Rust `master_modules::ModuleInfo`, TS
`src/bindings/internal.ts`). Backfilled so far: `sidecar_demo.json`
(`architecture: "sidecar"`, `protocol_version: 1`) and `notes.json`
(`architecture: "embedded"`, `events_io.emits: ["notes.ready"]`).

## 7. Loop 2 consolidation fields (schema superset)

`MANIFEST_VERSION` still stays **1** — three more additive, optional fields,
promoted from **silently-dropped dialect keys** found during the 3-way manifest
consolidation (see `docs/modules/manifest-consolidation.md` §a): `feature_flags`
and `tool_types` were present in Master's own manifest JSON (and signage/sme)
but absent from the code schema, so serde/zod silently discarded them.

| Field | Type | Meaning |
| --- | --- | --- |
| `feature_flags` | `string[]` (default `[]`) | Feature flags a module gates on. Previously dropped on deserialization — promoting it fixes that data loss. |
| `tool_types` | `string[]` (default `[]`) | Tool-type tags for the module (same promotion). |
| `suites` | `string[]` (default `[]`) | Which app suites the module serves, e.g. `["signage","sme"]`. Aligns with the `AppConfig.active_suite` concept (docs/ARCHITECTURE.md §5). |

Serde skips empty vecs on serialization (`skip_serializing_if = "Vec::is_empty"`)
so canonical/signed bytes of existing manifests are unchanged; the zod schema
marks all three `.optional()`. They are also surfaced on `ModuleInfo`
(Rust + `src/bindings/internal.ts`) alongside the other manifest metadata.

**Out of scope (deliberate):** the signage-only catalog metadata keys
`catalog_ref`, `doc_ref`, `superseded_by` are NOT promoted — they are external
catalog/doc bookkeeping, foreign to Master's runtime contract.

