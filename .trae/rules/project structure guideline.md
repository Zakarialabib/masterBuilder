# Master — Project Structure Guideline

Auto-loaded workspace rule. Describes the **actual** layout of this repo
(the `master` Tauri + React app), so agents read real paths instead of
guessing. This replaces the stale "SMEMaster / `src/features/*` / `docs/01-…`"
references found in older harness text — those do not exist here.

> Companion to [`docs/AGENTS.md`](../docs/AGENTS.md) (multi-agent orchestration)
> and [`project_rules.md`](./project_rules.md) (workflow methodology).

---

## 1. Top-level layout

```
master/
├── src/                     # React 19 + TypeScript frontend
├── src-tauri/               # Tauri v2 Rust host (the binary: master.exe)
├── crates/modules/          # Tauri-free reusable SDK (consumed by host + sidecars + sibling apps)
├── sdk/signage-source-sdk/  # Standalone signage SDK (Rust) + examples/
├── module-manifests/        # JSON module manifests (crm.json, display.json, …) loaded at runtime
├── docs/                    # PLAN.md, DECISIONS.md, INDEX.md, COMPONENTS.md, ARCHITECTURE.md, AGENTS.md, specs/, reference/
└── .trae/                   # Agent harness: rules/ + commands/ (this folder)
```

## 2. Frontend (`src/`)

| Path | Role |
|------|------|
| `src/main.tsx`, `src/App.tsx` | Entry + router (react-router v7 data router). |
| `src/components/shell/` | `AppShell.tsx` (sidebar + **`<Outlet/>`** + header), `CommandPalette.tsx`. |
| `src/components/ui/` | Design-system primitives: `Card`, `Modal`, `SegmentedControl`, `DataList`, `EmptyState`, `PageHeader`, `Toaster`, `PageTransition`. |
| `src/components/data/` | `ModelTable.tsx` (editable DataTable), `DataTable.tsx`. |
| `src/components/modules/` | `ModuleCard`, `SetupWizard`, `ImportDropzone`, `Paywall`. |
| `src/components/theme/` | `ThemeProvider.tsx`, `ThemeSwitcher.tsx` (accent + dark/light + glass). |
| `src/components/docs/` | `KnowledgeDrawer.tsx` (⌘? knowledge panel). |
| `src/components/settings/` | `AppConfigPanel.tsx`. |
| `src/routes/` | One file per page: `Dashboard`, `Modules`, `DatabaseStudio`, `CrudBuilder`, `ModelBuilder`, `Automation`, `BlockEditor`, `Logs`, `Settings`, `Login`. Each uses `PageHeader` + `Card`. |
| `src/hooks/` | `index.ts` (useHealth/useModules/useAuth/useConfig/useEntitlement/useLogs), `useDatabase.ts`, `useModels.ts`, `useAutomation.ts`, `useLicense.ts`. |
| `src/stores/` | Zustand stores split by domain: `ui`, `session`, `notifications`. |
| `src/bindings/internal.ts` | **The IPC contract** — hand-maintained TS wrappers (`ipc.modulesList()` → Rust `modules_list`). Single source of truth for frontend↔Rust types. |
| `src/lib/i18n.ts` | react-i18next init (**scaffolded, not yet consumed** — no `t()` calls yet). |
| `src/styles/globals.css` | CSS variables (`--surface`, `--accent`, …) + `html[data-accent=…]` / `[data-theme]` themes. |

### Styling reality (do not follow stale rules)
- Tokens are **raw hex CSS vars** in `globals.css` (`--surface: #141417`),
  consumed via Tailwind arbitrary values: `bg-[var(--surface)]`,
  `text-[var(--text)]`, `border-[var(--border)]`. There is **no** `hsl(var(--…))`.
- **i18n** is scaffolded but **not adopted** — components use plain English
  strings. Do **not** require `t()` yet.
- **RTL** is **not adopted** — physical `left`/`right` and `ml-*`/`mr-*` are fine
  for now; logical properties are optional until RTL is a requirement.

## 3. Backend (`src-tauri/src/`)

| Path | Role |
|------|------|
| `main.rs`, `lib.rs` | App entry; `tauri::generate_handler![…]` registers all commands. |
| `ipc/mod.rs` | **All `#[tauri::command]` functions live here.** Adding IPC = edit this file + `src/bindings/internal.ts`. |
| `db/mod.rs`, `db/dynamic.rs` | SQLite via sqlx; dynamic schema, migrations, import. |
| `auth/mod.rs` | Auth provider + sessions. |
| `modules/mod.rs` | Module registry / manifest loading / lifecycle. |
| `automation/mod.rs` | Event log, rules, webhooks. |
| `config.rs`, `state.rs`, `error.rs`, `log.rs` | App config, shared state, error type, logging. |

### IPC boundary (the one rule that always holds)
- Frontend **never** calls raw `invoke()`. It imports `ipc` from
  `@/bindings/internal` and calls typed wrappers.
- Rust command `modules_list` ⇄ TS `ipc.modulesList()` (snake_case ⇄ camelCase).
- Any new capability = **two edits**: `src-tauri/src/ipc/mod.rs` (command) **and**
  `src/bindings/internal.ts` (wrapper). Keep them in sync.

## 4. SDK crate (`crates/modules/`)

Tauri-free: `src/module.rs`, `src/query.rs`, `src/manifest.rs`, `src/event.rs`,
`src/auth.rs`, `src/sidecar.rs`, `src/config.rs`. This is the shared engine
(host, sidecars, and the `sdk/signage-source-sdk` consume it). **Never** add
app-specific UI/TAO logic here — keep it portable.

## 5. Docs (`docs/`)

| File | Purpose |
|------|---------|
| `PLAN.md` | Roadmap, phases (R/T/U/CV/EX + V1–V5 DX track). **Start here for "what's next".** |
| `DECISIONS.md` | Numbered architecture decisions (§1–§36). Append a new `## N.` per significant change. |
| `INDEX.md` | Doc index + Reference/history subsection. |
| `COMPONENTS.md` | Living catalog of UI primitives. |
| `ARCHITECTURE.md` | System architecture. |
| `AGENTS.md` | Multi-agent orchestration (roles, ownership map, verification gate). |
| `specs/`, `reference/` | Per-feature specs; superseded material (marked `> SUPERSEDED`). |

## 6. When adding a file
- New page → `src/routes/<Name>.tsx` + a `<Route>` in `App.tsx`; wrap in
  `PageHeader` + `Card`; add a `SegmentedControl`/filter + `EmptyState`.
- New primitive → `src/components/ui/<Name>.tsx` + an entry in `COMPONENTS.md`.
- New IPC → `ipc/mod.rs` command **and** `bindings/internal.ts` wrapper, then a
  `DECISIONS.md` note.
