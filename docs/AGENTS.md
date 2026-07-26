# AGENTS.md — Multi-agent orchestration for Master

This file is the operating manual for running the **Master** build with multiple
AI agents in parallel. Master is a **builder app**: onboarding → scaffolding →
discover → import → module-manifest runtime, with a **dev-mode toggle** that
hides all builder surfaces ("secret sauce") from end-users. It exists because
the project is large (Rust host + React frontend + `master-modules` SDK) and
several independent surfaces can be built at once **if** file ownership is
respected.

> **Scope (2026-07-14):** Master is the **product**, not a portable kernel. The
> earlier "convergence / port the SDK into Simple-Signage & smeMaster" thesis is
> **DROPPED** (DECISIONS §51). The sibling repos `/c/laragon/www/Simple-Signage`
> and `/c/laragon/www/smeMaster` are **READ-ONLY reference material** for
> component patterns — never ported. Use them to build better versions _inside_
> Master. The `docs/platform/*` docs are SUPERSEDED (retained for history).

Read this **before** launching or writing an agent. The rules below are what
keep a parallel run from producing a tree that no longer compiles.

---

## 1. Two roles

### Orchestrator (the lead agent / human)

Owns the whole run. Responsibilities:

- Reads the roadmap ([PLAN.md](./PLAN.md)) and decides the batch.
- Writes each agent's **brief** (scope + owned files + verification gate).
- Integrates agent output, updates [DECISIONS.md](./DECISIONS.md) with a new
  `## N.` section, and commits in logical chunks.
- Runs the verification gate and pushes to `origin/dev` in batches.
- **Never** lets a leaf agent commit, push, or modify shared/contracted files
  outside its assigned scope.

### Leaf agent (subagent)

Builds one disjoint piece. Responsibilities:

- Works only inside its **owned file set** (see §3).
- May **read** any file, but may **modify** only owned files.
- Self-verifies with `tsc --noEmit` + `vitest run` + `vite build`.
- Returns a short summary (what changed, what it verified). It does **not**
  commit or push.

---

## 2. Verification gate (every chunk, before commit)

Run in this order; all must pass:

```powershell
npx tsc --noEmit -p tsconfig.json     # 0 errors
npx vitest run                        # if the agent touched logic/added tests
npx vite build                        # must succeed (frontend bundle)
cargo test                            # if the agent touched Rust
```

The orchestrator confirms green, then commits. A red gate = the chunk is not
committed; the agent is sent back to fix.

> Established convention (DECISIONS §33): ship on the **`dev`** branch, push in
> **verified chunks**. Each chunk runs `tsc` + `vitest` + `vite build`
> (Rust: `cargo test`) before commit/push. Never commit to `main`/`master`.

---

## 3. File-ownership map

### Single-owner (shared / contracted) — do NOT modify from a leaf agent

These are touched only by the orchestrator or a dedicated serialized agent.

| File / dir                                                                                         | Why single-owner                                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/bindings/internal.ts`                                                                         | The IPC contract. Every frontend + Rust command depends on it. New IPC = serialized Rust agent.                                                         |
| `src/hooks/useDatabase.ts`, `useAutomation.ts`, `useModels.ts`, `useLicense.ts`                    | Shared hooks (separate files). Multiple routes depend on them.                                                                                          |
| `src/hooks/index.ts` (`useHealth`, `useModules`, `useAuth`, `useLogs`, `useLogStats`, `useConfig`) | Shared hooks defined in the barrel, not separate files. Single-owner, orchestrator-only.                                                                |
| `src/stores/index.ts` (`useUi`, `useSession`)                                                      | Global state defined in the barrel. `devMode` lives in `useUi`.                                                                                         |
| `src/stores/notifications.ts`                                                                      | Global state (separate file).                                                                                                                           |
| `src-tauri/src/ipc/mod.rs`                                                                         | All IPC command definitions live here.                                                                                                                  |
| `crates/modules/src/*`                                                                             | The Tauri-free SDK; consumed by host + sidecars + sibling apps.                                                                                         |
| `src/lib/bus.ts`, `src/lib/model.ts`, `src/lib/manifest.ts`, `scripts/master-make.mjs`             | Laravel-inspired core: typed event bus, `defineModel` CRUD, zod manifest schema, artisan-like generator. Consumed by many routes; treat as shared core. |
| `docs/PLAN.md`, `docs/DECISIONS.md`, `docs/INDEX.md`                                               | Roadmap + audit; orchestrator-owned.                                                                                                                    |

### Per-agent scopes (examples from the current batch)

| Agent                      | Owns (may modify)                                                                                      | Reads (may not modify)                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| **V2 — CrudBuilder**       | `src/routes/CrudBuilder.tsx`                                                                           | `useDatabase` (uses `db_query` params)  |
| **V1 — import UI**         | `src/components/modules/ImportDropzone.tsx` (new), `src/routes/DatabaseStudio.tsx`                     | `useDatabase`, waits on `db_import` IPC |
| **V3/V4 — Settings/Theme** | `src/routes/Settings.tsx`, `src/components/settings/AppConfigPanel.tsx` (new)                          | `useUi`, `useConfig`                    |
| **Automation polish**      | `src/routes/Automation.tsx`                                                                            | `useAutomation`                         |
| **Rust — new IPC**         | `src-tauri/src/ipc/mod.rs` (command), `src/bindings/internal.ts` (binding), relevant `src-tauri/src/*` | —                                       |

---

## 4. Adding a new IPC command (serialized, never parallel)

A leaf agent that needs a capability the backend doesn't expose must **not**
edit `internal.ts` or `ipc/mod.rs` itself. Instead:

1. Orchestrator spins a **single Rust agent** that:
   - Adds the `#[tauri::command]` in `src-tauri/src/ipc/mod.rs`.
   - Adds the matching async function to `src/bindings/internal.ts`.
   - Runs `cargo test` + `tsc --noEmit`.
2. Only after that lands do UI agents consume the new command in parallel.

This keeps `internal.ts` and `ipc/mod.rs` single-writer and avoids merge
conflicts on the contract.

---

## 5. Commit / push convention

Each agent's output becomes **one logical commit** on `dev`:

```
feat(ui):  <scope> — <what changed>
docs:      <what doc changed>
fix(core): <rust change>
```

Message body (optional but encouraged): what changed + verification gate
result. The orchestrator groups related agents into a single `git push
origin dev` once all chunks in the batch are green.

> The historical reference plan (`docs/reference/foundation-skeleton-plan.md`)
> is **SUPERSEDED** — do not follow its stack choices (React 18 / Mantine /
> Specta). Current stack is React 19 + Tailwind 4 + hand-maintained bindings.

---

## 6. Current roadmap batch (per PLAN §4)

| Phase                                 | Deliverable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Agent scope                                                                                                                                                                                                                                                        | Status                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| V1–V5, V4-N3                          | DX track: import, CrudBuilder, theming + app config, setup wizard, config_fields                                                                                                                                                                                                                                                                                                                                                                                                                   | `CrudBuilder.tsx`, `ImportDropzone.tsx`, `DatabaseStudio.tsx`, `Settings.tsx`, `AppConfigPanel.tsx`, `SetupWizard.tsx`                                                                                                                                             | **done** (§37–§40)                            |
| R                                     | Local catalog + marketplace (slice 1)                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `catalog.rs` + `Catalog.tsx` + demo manifests                                                                                                                                                                                                                      | **done** (§41)                                |
| T                                     | RBAC (slice 1: roles + actor_roles + rbac_check)                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `rbac/mod.rs` + `Roles.tsx`                                                                                                                                                                                                                                        | **done** (§42); boundary enforcement deferred |
| Sidebar / Settings                    | Clean grouped sidebar (Workspace/Data/Build/Modules/System) + cohesive Settings (theme, app config, license)                                                                                                                                                                                                                                                                                                                                                                                       | `AppShell.tsx`, `Settings.tsx`                                                                                                                                                                                                                                     | **done** (§44)                                |
| Module-DB discoverability             | `module_manifest` IPC + `ModulePage` detail (tables → Crud Builder deep-link); CrudBuilder `?table=` deep-link                                                                                                                                                                                                                                                                                                                                                                                     | `ipc/mod.rs`, `ModulePage.tsx`, `CrudBuilder.tsx`                                                                                                                                                                                                                  | **done** (§44)                                |
| Master core + elements                | Canonical plan [`MASTER-CORE.md`](./MASTER-CORE.md); unify rows on `DataTable`; ModelBuilder discoverability; Automation↔module events                                                                                                                                                                                                                                                                                                                                                             | `DataTable.tsx`, `CrudBuilder.tsx`, `ModelBuilder.tsx`, `Automation.tsx`                                                                                                                                                                                           | **done** (§46)                                |
| Modular platform pillars              | RBAC boundary (require_feature + Actors UI), module config persist (`config_set_module`), remote catalog (`catalog_fetch` + URL install), generic manifest→page (`ModulePage` for all 69)                                                                                                                                                                                                                                                                                                          | `ipc/mod.rs`, `lib.rs`, `catalog.rs`, `modules/mod.rs`, `error.rs`, `Roles.tsx`, `ModulePage.tsx`, `Catalog.tsx`, `DatabaseStudio.tsx`                                                                                                                             | **done** (§47)                                |
| Master-class surfaces                 | Four interdependent pages: ModulePage (hub) · Config (aggregator) · Theming (token layer) · Crud (table editor) — cross-wired, award-class UX                                                                                                                                                                                                                                                                                                                                                      | `ModulePage.tsx`, `Config.tsx` (new), `Theming.tsx` (new), `CrudBuilder.tsx`, `PageTransition.tsx`, `AnimatedRoutes.tsx`, `AppShell.tsx`                                                                                                                           | **done** (§48)                                |
| Liquid-glass theming + core surfacing | Robust liquid-glass engine (`--glass-*` + `Glass` + `glassIntensity`) applied to desktop/app/crud; UI surfacing of topological boot order (`topoOrder` + Start-all-ordered) + RBAC on lifecycle (lock when actor lacks `module:control`)                                                                                                                                                                                                                                                           | `globals.css`, `ThemeProvider.tsx`, `Glass.tsx` (new), `Theming.tsx`, `AppShell.tsx`, `CommandPalette.tsx`, `Modal.tsx`, `ConfirmDialog.tsx`, `ModulePage.tsx`, `Config.tsx`, `Catalog.tsx`, `CrudBuilder.tsx`, `Modules.tsx`, `internal.ts`, `topoOrder.ts` (new) | **done** (§50)                                |
| Builder-app pivot                     | Dev-mode gate (`devMode` in `useUi` + `AppShell` dev-only nav filter + Builder toggle) hides builder surfaces from end-users; four builder stages: onboarding (SetupWizard → scaffold suite → land in builder), scaffold (Modules/ModuleCard per-module + bulk Scaffold via `moduleStart`), discover/import (Catalog + ImportDropzone + Ed25519 signed/unsigned), manifest authoring (ModulePage Scaffold + manifest editor + read-only component-library reference from Simple-Signage/smeMaster) | `stores/index.ts`, `AppShell.tsx`, `src/components/modules/SetupWizard.tsx`, `Modules.tsx`, `ModuleCard.tsx`, `Catalog.tsx`, `ImportDropzone.tsx`, `ModulePage.tsx`                                                                                                | **done** (§51)                                |
| **DROPPED** — convergence/port thesis | The "port `master-modules` SDK into Simple-Signage & smeMaster" / CV horizon is **dropped** (2026-07-14, DECISIONS §51). Master is the product; siblings are read-only reference. `docs/platform/*` retained as SUPERSEDED history.                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                  | **dropped**                                   |
| T-cont / R-cont                       | User-directory/workspaces for real actors; spread `require_feature` to all IPC; promote `catalog_fetch` to a full remote registry (versioning/update)                                                                                                                                                                                                                                                                                                                                              | mixed                                                                                                                                                                                                                                                              | next                                          |

> DX track (V1–V5) is fully shipped and verified on `origin/dev` (DECISIONS §37–§40). R (§41) and T (§42) shipped as first slices. The orchestration loop now maintains the **dashboard/sidebar/settings** surface and the **module → DB → CRUD** discoverability bridge so any imported module's tables are editable in CrudBuilder.

---

## 7. Agent brief template

Copy this when assigning work:

```
ROLE: leaf agent
SCOPE: <one line>
OWNED FILES (may modify): <paths>
READ-ONLY (may not modify): <paths>
TASK: <exact deliverable, with acceptance criteria>
VERIFICATION GATE: tsc --noEmit 0; vitest run (if logic); vite build ok
CONSTRAINTS: no commit/push; no edits to shared files; follow NAMING-CONVENTION.md
RETURN: short summary of changes + what you verified
```

Keep each brief to **one disjoint file set** so agents never collide. If a
brief would require touching a single-owner file, split it: the shared change
becomes its own serialized task owned by the orchestrator/Rust agent.
