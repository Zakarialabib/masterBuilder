> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# Monetization

Master's monetization follows the **same model designed for smeMaster** (docs
`06-ROADMAP/10..13`). It is expressed as **optional modules + Rust-authoritative gating**, not
hardcoded paywalls — so it slots into Master's module system instead of forking the UI.

> Source of truth: `smeMaster/docs/06-ROADMAP/`
> - `10-monetization-entitlement-engine.md`
> - `11-monetization-frontend-paywall.md`
> - `12-monetization-asset-delivery.md`
> - `13-monetization-mobile-strategy.md`
>
> All four are marked **Deferred (post-v1.0)** and **unstarted** in smeMaster. Master adopts
> the *design* but implements it as portable modules.

---

## 1. Three-axis model

Borrowed from the Wondershare analysis referenced in those docs:

1. **Plan tier** — `LicenseState` (Ed25519-signed license, HW binding, tier resolution:
   `basic` / `pro` / ...).
2. **Capabilities** — feature flags derived from the plan (`FEATURE_FLAGS` in siblings).
3. **Individually purchased modules / assets** — per-module or per-template ownership that
   overrides plan grants (ownership checked *before* plan grant).

Resolution order (single call): `check_entitlement(user, feature) -> owned? -> plan_grants? -> deny`.

## 2. Where it lives in Master

| Layer | Master location | Status |
|-------|----------------|--------|
| Feature flags (capabilities) | `config/AppConfig.feature_flags` + `config_set_flag` IPC | **done** (KV-backed) |
| App suite selection | `config/AppConfig.active_suite` | **done** |
| License / entitlements | `module-manifests/licensing.json` (declared) + `licensing` module (deferred) | stub |
| Paywall UI | optional React component (deferred) | — |
| Asset delivery (templates, blocks) | `BlockEditor` JSON + future `assets` module | partial |

The skeleton already provides the **gating surface**: `useConfig` exposes feature flags, and
the module registry can mark optional modules `always_active=false` so they only activate when
entitled. The Rust `EntitlementEngine` (unifying license + subsystems + tools into one
`check_entitlement`) is a deferred optional module, not core.

## 3. Mobile

Same rule as smeMaster: **all entitlement logic stays in Rust** (single source of truth); mobile
uses the same IPC commands as desktop. Paywalls render as bottom sheets using the existing
`AdaptiveBottomSheet` pattern. Master's `WindowManager` already falls back to in-tab routing on
Android, so a paywall bottom sheet is a route, not a separate window.

## 4. Asset delivery

Templates, block layouts, and premium modules are delivered as **assets** (a deferred `assets`
module). The `BlockEditor` already serializes pages to JSON, so premium templates are just
JSON distributed via the asset pipeline — no code change to the editor.

## 5. Implementation order (when picked up)

1. `licensing` module: `LicenseState` (Ed25519, HW binding) + `EntitlementEngine.check_entitlement`.
2. Wire `check_entitlement` into `module_ensure_active` so unentitled optional modules stay `inactive`.
3. Frontend paywall component (bottom-sheet on mobile, modal on desktop) triggered by
   `SubsystemInactive`/`entitlement` errors from IPC.
4. `assets` module for premium template/block delivery.
5. Mobile sheet rendering + offline purchase-state cache.

## 6. Why modules, not forks

Keeping monetization as optional modules means Simple-Signage, smeMaster, and Master share the
same entitlement/asset *design* — but each implements it independently (sibling repos are read-only reference, §51); do not copy code between them.
