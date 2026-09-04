> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# SDK — signage-source-sdk

`master/sdk/signage-source-sdk/` is a **standalone TypeScript package** (`@signsync/source-sdk` — archived: signsync; new code uses `@signagemaster/source-sdk`)
for authoring signage channel sources. It is home-grown (no Stremio code) and reusable by any
app, including Master.

## What it provides

- `defineSource(def)` — build + validate a channel-source manifest (derives `provides`, fills defaults).
- `validateManifest(x)` — parse raw JSON through the zod schema, throw on invalid.
- `serveManifest(m)` / `listen(m, port?)` — Node dev server so authors test manifests locally.
- `examples/` — example manifests + a generator (`generate.ts`) that produces + validates N manifests.

## Why it's here

It is the concrete implementation of the "reusable, extensible channel sources" idea
(see the archived `SOURCE_SDK_AND_PROXY.md`). Because it has **no dependency on the app**,
Master (and Simple-Signage) consume its manifests via the channel module without coupling.

## Status

Already type-checks and the generator validates manifests end-to-end (per the original spec's
quality gates). It is an **optional** building block — not part of the core skeleton's boot path.

## Try it

```bash
cd sdk/signage-source-sdk
npm install
npx tsc --noEmit
npx tsx examples/generate.ts 5   # generate + validate 5 manifests
```
