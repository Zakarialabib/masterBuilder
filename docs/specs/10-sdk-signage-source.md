# Spec — `signage-source-sdk`

> The SDK that makes "author once, register many" a module pattern: sources
> declare a manifest and are consumed by the signage player, integrated into
> Master's module system. Code-verified against `sdk/signage-source-sdk/`.

---

## 1. Overview

- **One-line purpose:** a standalone TypeScript package (`@signsync/source-sdk` — archived: signsync; new code uses `@signagemaster/source-sdk`)
  for authoring signage channel sources that the player registers and renders.
- **Why it exists:** it turns "author once, register many" into a **module
  pattern** — a source *is* a sidecar-style provider with a manifest + a serve
  endpoint, which maps exactly onto Master's module transport seam (see
  `docs/SDK-AND-INSPIRATION.md §1`).
- **Layer:** `sdk` — a dependency-light authoring SDK under `sdk/`, with **no UI
  imports** and no dependency on the app (`sdk/signage-source-sdk/src/index.ts`).

## 2. Scope

**In scope**
- Manifest contract: `ChannelSourceManifest` types + zod validators (`types.ts`, `schema.ts`).
- Authoring helpers: `defineSource` builder + `validateManifest` (`define.ts`, `schema.ts`).
- Dev server: `serveManifest` / `listen` to test manifests locally (`serve.ts`).
- Feed-kind taxonomy: `video|audio|image|live|rss|weather|web|playlist` (`types.ts:7`).

**Out of scope** (locked per `PLAN.md §5`)
- The signage player / module runtime that *consumes* manifests (separate).
- Alignment of this manifest with Master's `ModuleManifest` (tracked in Todo).

## 3. Status & checklist

> Status: `done`. The package exists, type-checks, and its generator validates
> manifests end-to-end (`docs/SDK.md`).

- [x] Standalone package `@signsync/source-sdk` scaffolded (`sdk/signage-source-sdk/package.json`) — archived: signsync; new code uses `@signagemaster/source-sdk`.
- [x] `ChannelSourceManifest` contract types + 8 feed kinds (`sdk/signage-source-sdk/src/types.ts:73`).
- [x] `channelSourceManifestSchema` zod validator w/ superRefine (`sdk/signage-source-sdk/src/schema.ts:102`).
- [x] `defineSource` builder deriving `provides` + defaults (`sdk/signage-source-sdk/src/define.ts:26`).
- [x] `serveManifest` / `listen` dev server (`sdk/signage-source-sdk/src/serve.ts:16`).
- [x] Public API barrel (`sdk/signage-source-sdk/src/index.ts`).

## 4. Architecture & contract

A source author declares a **manifest**; `defineSource` fills defaults
(`manifestVersion: 1`, `refreshInterval: 300`) and derives `provides` from the
feeds' kinds unless supplied (`define.ts:12`). The zod schema then enforces the
core invariant: every feed `kind` must be declared in `provides`, plus unique
feed ids (`schema.ts:117`).

```ts
// types.ts:73 — the authoring contract
export interface ChannelSourceManifest {
  id: string;              // reverse-DNS, e.g. 'com.signagemaster.cctv' (archived: `com.signsync.cctv`)
  name: string;
  version: string;
  manifestVersion?: number;
  provides: ChannelFeedKind[];   // feed kinds this source can serve
  feeds: ChannelFeed[];          // concrete feeds (must be a kind in `provides`)
  baseUrl?: string;
  refreshInterval?: number;
  auth?: ChannelManifestAuth;
  config?: SourceConfigField[];
}

// schema.ts:117 — superRefine invariant
.superRefine((manifest, ctx) => {
  const provided = new Set(manifest.provides);
  for (const feed of manifest.feeds) {
    if (!provided.has(feed.kind))
      ctx.addIssue({ /* Feed '<id>' kind '<kind>' not declared in 'provides' */ });
  }
});
```

Feed kinds are lower-case tokens (`types.ts:7`) and the per-feed `superRefine`
(`schema.ts:58`) additionally requires `uri` for `video|audio|live`, `url` for
`rss|web|weather`, and non-empty `items` for `playlist`. `serveManifest` exposes
the manifest as JSON at `/manifest.json` with CORS (`serve.ts:16`).

## 5. Todo (next)

Prioritized next steps, each with acceptance criteria.

- [ ] **N1** — Align SDK manifest with Master's `ModuleManifest` (`crates/modules/src/lib.rs`); done when a `ChannelSourceManifest` round-trips into `module-manifests/<id>.json` without a translation layer.
- [ ] **N2** — Converge `feeds` → module `events[]`: done when each feed kind emits a `domain.event` the player subscribes to (mirror `NAMING-CONVENTION.md §5`).
- [ ] **N3** — Resolve id-naming distinction: module id is `snake_case` (`crm`) while SDK source id is reverse-DNS (`com.signagemaster.cctv` — archived: `com.signsync.cctv`); document the mapping in the module registry (`NAMING-CONVENTION.md §9`).

## 6. Technical sheet

Single source of truth for identifiers. Mirror `docs/NAMING-CONVENTION.md §9`.

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| SDK source id | reverse-DNS | `com.<vendor>.<feed>`, e.g. `com.signagemaster.cctv` (archived: `com.signsync.cctv`) (`types.ts:74`) |
| Manifest type | `ChannelSourceManifest` | PascalCase TS interface (`types.ts:73`) |
| Feed kinds | lower-case tokens | `video\|audio\|image\|live\|rss\|weather\|web\|playlist` (`types.ts:7`) |
| Validator | zod `channelSourceManifestSchema` | `superRefine` enforces kind∈provides (`schema.ts:102`) |
| Builder | `defineSource(def)` | derives `provides`, fills defaults (`define.ts:26`) |
| Dev server | `serveManifest` / `listen` | serves `/manifest.json`, CORS (`serve.ts:16`) |
| TS files | `PascalCase.ts` (no UI) | `types.ts`, `schema.ts`, `define.ts`, `serve.ts` |

## 7. References

- `docs/SDK.md` (status + try-it)
- `docs/SDK-AND-INSPIRATION.md` §1 (pattern origin, Declare→Validate→Serve→Subscribe)
- `docs/NAMING-CONVENTION.md` §9 (SDK identifiers)
- source: `sdk/signage-source-sdk/src/{types,schema,define,serve,index}.ts`, `sdk/signage-source-sdk/package.json`
