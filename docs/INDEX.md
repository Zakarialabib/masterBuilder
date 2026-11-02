# Master — Documentation Index

**Master** is an open-source, modular **builder app** built on
**Tauri v2 + Rust + React 19 + Tailwind 4**. It lets you build modular business
apps from onboarding → scaffolding → discover/import → manifest authoring, with a
dev-mode gate that hides the builder "secret sauce" from end-users.

> **Pivot (2026-07-14, DECISIONS §51):** Master is the **product**, not a portable
> kernel. The prior "converge smeMaster + Simple-Signage into Master" thesis is
> **DROPPED**. The sibling repos (`/c/laragon/www/Simple-Signage`,
> `/c/laragon/www/smeMaster`) are **READ-ONLY reference** for component patterns
> and templates — no code is ported into Master. The convergence/compatibility docs
> are kept for archaeology only.

→ **Start at [README.md](./README.md)** for the project overview + quick start.
→ See [ROADMAP.md](./ROADMAP.md) for what's done / what's left / what to work on next.
→ **Canonical architecture plan:** [MASTER-CORE.md](./MASTER-CORE.md) — the manifest-driven runtime (scan → verify → provision → ModulePage → CrudBuilder) + the reusable elements (DataTable, CrudBuilder, ModelBuilder, Automation, ModulePage). Read it before scoping a leaf.

---

## Top-level docs (read in order)

| # | Doc | What it gives you |
|---|-----|-------------------|
| 1 | [README.md](./README.md) | Project overview + quick start + where to go next |
| 2 | [ROADMAP.md](./ROADMAP.md) | Phase status: ✅ done / 🔲 next / 📋 which spec to pick up |
| 3 | [ARCHITECTURE.md](./ARCHITECTURE.md) | Workspace layout, boot sequence, core concerns |
| 4 | [DEVELOPER-GUIDE.md](./DEVELOPER-GUIDE.md) | How to build/extend Master; **for AI agents** — IPC contract, commands, gotchas |
| 5 | [NAMING-CONVENTION.md](./NAMING-CONVENTION.md) | Canonical naming rules (read before naming anything) |
| 6 | [AGENTS.md](./AGENTS.md) | Multi-agent orchestration — roles, ownership map, verification gate |
| 7 | [CONTRIBUTING.md](./CONTRIBUTING.md) | How to contribute — setup, gate, architecture, styling, UX contracts |
| 8 | [DECISIONS.md](./DECISIONS.md) | 52 numbered architecture decisions (ADRs) with rationale + verification |
| 9 | [COMPONENTS.md](./COMPONENTS.md) | Living catalog of UI primitives |

---

## Module system (`docs/modules/`)

| File | What it covers |
|------|----------------|
| [module-system.md](./modules/module-system.md) | Module trait, manifest, discovery, lifecycle, transports |
| [module-contract.md](./modules/module-contract.md) | Manifest schema, registry behavior, catalog |
| [module-signing.md](./modules/module-signing.md) | Ed25519 manifest signing (Phase Q) |
| [automation.md](./modules/automation.md) | Phase S — EventBus fan-out, webhooks, automation rules, event log |

---

## Builders (`docs/builders/`)

| File | Builder | Phase |
|------|---------|-------|
| [datatable.md](./builders/datatable.md) | DataTable / ModelTable component | D, H |

---

## Platform concerns (`docs/platform/`)

| File | What it covers |
|------|----------------|
| [theming.md](./platform/theming.md) | Design tokens, accent/dark/light/glass themes |
| [monetization.md](./platform/monetization.md) | Entitlement model as optional modules |
| [compatibility.md](./reference/compatibility.md) | ~~Moving code between Simple-Signage / smeMaster / Master~~ — **SUPERSEDED — DROPPED 2026-07-14, §51; historical reference (no porting)** |
| [convergence.md](./reference/convergence.md) | ~~Convergence thesis (smeMaster + Simple-Signage → Master)~~ — **SUPERSEDED — DROPPED 2026-07-14, §51; historical reference (archaeology only)** |
| [sdk.md](./platform/sdk.md) | signage-source-sdk |
| [sdk-and-inspiration.md](./platform/sdk-and-inspiration.md) | SDK design + inspiration sources |
| [packages.md](./platform/packages.md) | Asset pipeline / premium delivery |
| [workflow.md](./platform/workflow.md) | Module + builder workflows |
| [modular-comparison-and-roadmap.md](./platform/modular-comparison-and-roadmap.md) | Competition, convergence, DX/wizard design — **CV rows DROPPED per §51** |
| [self-learning.md](./platform/self-learning.md) | Self-learning / agent loop patterns |

---

## Specs (`docs/specs/`) — each has Overview / Status checklist / Todo / Technical sheet

| File | Component | Phase | Status |
|------|-----------|-------|--------|
| [01-module-system.md](./specs/01-module-system.md) | Module trait, manifest, discovery, lifecycle, transports | C,G,L | ✅ (Q done — §30) |
| [02-database-builder.md](./specs/02-database-builder.md) | Dynamic DDL + CRUD + migrations import | D,H | ✅ (V1 done) |
| [03-crud-builder.md](./specs/03-crud-builder.md) | Auto CRUD UI + filters/pagination | F | ✅ (V2 done) |
| [04-block-editor.md](./specs/04-block-editor.md) | Drag-drop page builder | E,J | ✅ |
| [05-dynamic-model.md](./specs/05-dynamic-model.md) | Dynamic Model abstraction | P | ✅ |
| [06-automation-engine.md](./specs/06-automation-engine.md) | Event surface + automation | S | ✅ |
| [07-licensing-entitlements.md](./specs/07-licensing-entitlements.md) | Licensing + entitlements + signing | I | ✅ (Q done — §30) |
| [08-setup-wizard.md](./specs/08-setup-wizard.md) | Setup Wizard stepper | V5 | ✅ |
| [09-theming-app-config.md](./specs/09-theming-app-config.md) | Theming (V3) + App config (V4) | V3,V4 | ✅ (V4 N3 done — §44) |
| [10-sdk-signage-source.md](./specs/10-sdk-signage-source.md) | signage-source-sdk | SDK | ✅ |
| [11-plugin-architecture-evolution.md](./specs/11-plugin-architecture-evolution.md) | Plugin platform evolution: SDK lifecycle, sidecar protocol v1, `crates/plugin-*` convention, manifest evolution, signed catalog install | Gates 0–5 | 🔲 next (Gate 0 done — spec) |
| [12-mobile-companion.md](./specs/12-mobile-companion.md) | Mobile companion standalone — signagemaster-companion (Tauri Android, adaptive fleet UI, license+QR pairing, APK/AAB → Play) | Mobile Gates 1-5 | ✅ done (Gates 1-5 shipped 2026-09-04, 29b10b3+42c9ec1+7076013+7d7c7dd) |
| [13-cratelab-conformance-engine.md](./specs/13-cratelab-conformance-engine.md) | CrateLab Active Conformance Engine & Continuous Release Gate (10 concept specs, self-healing, golden cassettes, release gate) | Phases A–D | 🔲 next (RFC approved) |
| [_TEMPLATE.md](./specs/_TEMPLATE.md) | Spec format to copy for new components | — | — |

---

## Reference (`docs/reference/`) — superseded material, kept for context

| File | Description |
|------|-------------|
| [foundation-skeleton-plan.md](./reference/foundation-skeleton-plan.md) | **SUPERSEDED** original sub-project #1 skeleton plan. Predates round-2. Read only for archaeology. |
| [compatibility.md](./reference/compatibility.md) | **SUPERSEDED — DROPPED 2026-07-14, §51.** Moving code between Simple-Signage / smeMaster / Master. Historical reference only; no porting per §51. |
| [convergence.md](./reference/convergence.md) | **SUPERSEDED — DROPPED 2026-07-14, §51.** Convergence thesis (smeMaster + Simple-Signage → Master). Historical reference only; archaeology per §51. |

---

## External references

- `/c/laragon/www/modularized.md` — the full SMEMaster modular architecture spec (predates Master)
- `sdk/signage-source-sdk/` — reusable authoring SDK for signage channel sources
- smeMaster `docs/06-ROADMAP/10..13-monetization-*.md` — the monetization design Master adopts
