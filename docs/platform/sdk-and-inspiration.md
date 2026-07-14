> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# SDK & Inspiration

Where the **`signage-source-sdk`** pattern came from, how to reuse it, and what to
borrow from the previous *simple master* projects. This is the "inspiration"
consolidation the brief asked for — not a to-do list.

---

## 1. The `signage-source-sdk` pattern (in this repo at `sdk/signage-source-sdk/`)

A small, dependency-light **authoring SDK** that turns an external feed (RSS, API,
CMS) into signage-ready content. It is the best template we have for "let users
extend the system without touching core code."

### The four-step shape

```ts
// 1. DECLARE — describe the source + its manifest schema
export function defineSource(meta) { ... }      // src/define.ts
export function validateManifest(m) { ... }     // zod-validated  src/schema.ts

// 2. SERVE — expose the source over a local endpoint (CORS-free)
export function serveManifest(source, opts) {   // src/serve.ts
  // spins a ProxyServer; players fetch via http://localhost:<port>
}

// 3. SUBSCRIBE — react to changes
export function listen(source, handler) { ... }

// 4. COMPOSE — examples/ generate manifests from a prompt
// examples/generate.ts + examples/prompt.txt show AI-assisted manifest creation
```

### Why it's a good model (pros)
- **Declare → Validate → Serve → Subscribe** is a clean, repeatable contract.
- It maps exactly onto our module transport seam (a source *is* a sidecar-style
  provider with a manifest + a serve endpoint).
- `examples/prompt.txt` already shows the **AI-assisted authoring** path we want
  for the block editor's templates and the optional AI layer.

### Where to reuse it
| Target | Reuse as |
|--------|----------|
| **Module authoring** | A module *is* a source: `defineModule` → `validateManifest` → `serve` (the embedded/sidecar transport) → `listen` (events). |
| **Block / template library** | Templates are manifests; `serveManifest` → rendered into the block editor JSON. |
| **AI provider descriptors** | `defineSource` → an AI provider (image/video gen) that `serve`s assets into the player. |
| **Cross-app sync** | The local proxy = our `network.proxy_content` pattern, extended to push/pull. |

> The original `SOURCE_SDK_AND_PROXY.md` described the same idea at prose level;
> this SDK is the working code. Keep both in sync if you change the contract.

---

## 2. What to borrow from the previous projects

### Simple-Signage (SignSync CMS) — `c:\laragon\www\Simple-Signage\`
- **Three surfaces** (Playback / Studio / Content) → maps to our multi-window +
  standalone-mode story ([Module System §5](./MODULE-SYSTEM.md)).
- **Offline-first + local IPC boundary** (player never talks to the internet
  directly) → our `network.proxy_content` exists for exactly this; keep the
  "player is air-gapped, proxy is the only egress" rule.
- **Pro:** battle-tested offline model. **Con:** its CMS was a separate server —
  we want the same power *inside* one desktop app instead.

### smeMaster — `c:\laragon\www\smeMaster\docs\`
- **Scale reference:** ~773 IPC commands, 38 Zustand stores, module-scoped docs
  (`docs/modules/<name>.md`). Use this as the *ceiling* to avoid — 773 commands
  means the seams weren't abstracted enough. Prefer generic, manifest-driven
  commands over per-feature ones.
- **Block editor target (Paperling-grade):** dnd-kit + template registry +
  JSON-serializable blocks. Our `src/routes/BlockEditor.tsx` already starts here.
- **Deferred monetization (STATUS §8):** explicitly pushed to post-v1 — matches
  our "optional layer" decision.
- **Pro:** realistic module doc structure to copy. **Con:** the command explosion
  is a cautionary tale, not a template.

### signagesaas — `c:\laragon\www\signagesaas\`
- **Device integration SDKs** for Android / Raspberry Pi / Windows players — the
  "ship a thin client that talks to core" pattern. Reuse the *shape* for our
  standalone-mode modules and Android target.
- **Pro:** clean separation of player vs backend. **Con:** SaaS multi-tenant
  concerns we don't need (we're desktop/local-first).

---

## 3. Deferred / optional layers (do **not** build yet)

### Monetization (Wondershare-style) — `10–13-monetization-*.md`
Consolidated here as reference only. Borrow concepts, not the implementation:
- **Entitlement engine** (feature flags gated by license) → maps onto our
  `config_flags` + future `auth` plan entitlements.
- **Sunk-cost gating** (free tier limited, paid unlocks) → a good model for
  optional AI/sidecar modules.
- **Skip:** subscription billing, online license servers, telemetry — we're
  local-first; revisit only if a hosted product appears.

### Optional AI layer
- The `signage-source-sdk` + `examples/prompt.txt` already prove AI-assisted
  manifest/template generation. Sub-project #8 picks this up (ai-provider-hub,
  rag-engine). Keep it optional so core stays lean.

---

## 4. Pros / Cons — inspiration sources

| Source | Pros to borrow | Cons to avoid |
|--------|----------------|---------------|
| `signage-source-sdk` | Declare→Validate→Serve→Subscribe contract; reusable for modules/templates/AI | Small today; needs the transport seam to realize its potential |
| Simple-Signage | Offline-first, air-gapped player, 3 surfaces | Separate CMS server (we want it in-app) |
| smeMaster | Module doc structure, block-editor target | 773 commands = under-abstracted seams |
| signagesaas | Player/backend split, device SDKs | SaaS multi-tenancy we don't need |
| Monetization docs | Entitlement + sunk-cost gating model | Online billing/telemetry not for local-first |
