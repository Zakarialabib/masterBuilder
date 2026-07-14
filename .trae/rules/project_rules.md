Always use Context7 MCP when I need library/API documentation, code generation, setup or configuration steps without me having to explicitly ask.

This file is the enforceable companion to [`AGENTS.md`](./../docs/AGENTS.md) (project root `docs/`). It is auto-loaded as a workspace rule each session.

> **Adapted 2026-07-14** from the older "SMEMaster" harness: the project is now
> **`master`** (Tauri v2 + React 19). Stale paths (`docs/01-ARCHITECTURE/`,
> `src/features/*`, `src/shared/*`, `src-tauri/src/commands/mod.rs`) and the
> i18n/RTL/`hsl(var())` mandates below have been corrected to match the actual
> repo. See [`project structure guideline.md`](./project%20structure%20guideline.md)
> for the authoritative layout.

## **1. Step Phase Funnel (Core Methodology)**

**Every task must follow this sequential thinking process:**

1. **READ** → **Ingest context**: Relevant files + the matching `docs/` entry. Never assume.
2. **ANALYZE** → **Map impact**: Identify patterns, dependencies (Frontend ↔ Service ↔ Rust ↔ DB), and side effects.
3. **THINK** → **Sequential plan**: Formulate step-by-step approach. Use Sequential Thinking MCP for multi-step work.
4. **RECHECK** → **Architecture validation**: Cross-reference with existing patterns and the `master-modules` SDK engine (`crates/modules/`).
5. **EXECUTE** → **Chunked implementation**: Small, verifiable steps. One component at a time.

---

## **2. Technical Stack & Architecture Rules**

`master` is a **three-layer** app: React 19 UI → TypeScript service/IPC layer → Tauri v2 + Rust. Each layer has exactly one job. Current architecture: see [`docs/ARCHITECTURE.md`](./../docs/ARCHITECTURE.md) and [`docs/PLAN.md`](./../docs/PLAN.md).

### Frontend (React 19) — DOs & DON'Ts
✅ **DO:**
- Use React 19 features where applicable; prefer small, composable components in `src/components/*` and `src/routes/*`.
- Use TypeScript strict mode (`noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`) — fix type errors immediately.
- Implement proper **loading / error / empty** states for all async operations (every route uses `PageHeader` + `Card` + `EmptyState`).
- Use Tailwind v4 utility classes; consume design tokens via arbitrary values: `bg-[var(--surface)]`, `text-[var(--text)]`, `border-[var(--border)]`. **Tokens are raw hex CSS vars in `src/styles/globals.css`** (e.g. `--surface: #141417`, `--accent: #8b5cf6`); there is **no** `hsl(var(--…))`. Themes switch via `html[data-accent=…]` / `[data-theme]`.
- Zustand stores split by domain in `src/stores/` (`ui`, `session`, `notifications`); subscribe components to slices.
- Use `react-query` (`@tanstack/react-query`) for server state; `useModules`/`useHealth`/`useConfig` etc. live in `src/hooks/`.

❌ **DON'T:**
- **Don't call raw `invoke()`** — always go through the `ipc` object in `src/bindings/internal.ts` (the hand-maintained contract).
- **Don't hardcode colors** as `#fff`/`rgb(...)` inside components — use the `var(--*)` tokens.
- **Don't require i18n/RTL yet** — react-i18next is scaffolded in `src/lib/i18n.ts` but **no component calls `t()`**, and RTL (`dir="rtl"`, logical `ms-*`/`me-*`) is **not adopted**. Plain English strings + physical `left`/`right` are fine for now.
- **Don't put app-specific logic in `crates/modules/`** — that crate is Tauri-free and shared with sidecars + the `sdk/signage-source-sdk`.

### Backend (Tauri/Rust) — DOs & DON'Ts
✅ **DO:**
- Add **all** backend commands as `#[tauri::command]` in `src-tauri/src/ipc/mod.rs`, registered in `lib.rs` via `tauri::generate_handler![…]`.
- For **every** new command, also add the matching TS wrapper in `src/bindings/internal.ts` (snake_case Rust ⇄ camelCase TS, e.g. `modules_list` ⇄ `ipc.modulesList()`). Keep both in sync.
- Propagate errors with `anyhow`/`thiserror`; return `Result<T, String>` across IPC.
- Own the SQLite schema via `sqlx` in `src-tauri/src/db/` (migrations + dynamic DDL).
- Emit domain events through the EventBus (`src-tauri/src/automation/`) for cross-cutting effects.

❌ **DON'T:**
- Don't add UI/TAO logic to `crates/modules/` (keep it portable).
- Don't block the main thread; use async runtimes / spawn where needed.

### **Cross-Platform & IPC Rules**
✅ **DO:**
- Keep React ↔ Rust types consistent across the IPC boundary (`src/bindings/internal.ts` is the single source of truth).
- Route all IPC through `ipc.*` from `@/bindings/internal` — never raw `invoke()` in app code.
- Handle offline mode gracefully where relevant (local SQLite is the source of truth).
- Implement proper cleanup in `useEffect` and for Tauri listeners (`listen()` unsubscribes).

❌ **DON'T:**
- Write direct SQL in TypeScript.
- Mix web-only APIs without platform checks (`@tauri-apps/plugin-*`).
- Assume internet connectivity.

---

## **3. AI Agent Workflow Directives**

### **Tool Usage Protocol**
- **SearchCodebase / Grep / Glob**: Understand patterns before implementing.
- **Sequential Thinking MCP**: Multi-step planning; reduces reasoning token cost.
- **Context7 MCP**: Crate/library docs and setup/config snippets before writing Rust or adding deps.
- **Persistent Knowledge Graph MCP**: Document architecture decisions and session continuity.
- **File Operations**:
  - Read entire file before modifying.
  - Use SearchReplace for targeted edits; Write for new files.
  - Write in chunks (<200 lines) for large files.

### **Memory (Persistent Knowledge Graph)**
1. **Retrieve** relevant entities/relations at session start.
2. **Update** when new architecture decisions, recurring modules, or significant bugs are found (link to the `DECISIONS.md` §-entry).

### **Error Handling Protocol**
1. **Detect** the layer (Frontend / IPC / Backend / DB).
2. **Trace** the path: Component → `ipc.*` wrapper → Rust command (`ipc/mod.rs`) → sqlx.
3. **Fix**:
   - Frontend: error boundaries, add loading/error/empty states.
   - Backend: proper `Result` returns + error type.
   - IPC: command-name / DTO / serde mismatches (`snake_case` ⇄ `camelCase`).

### **Code Quality Enforcement**
- **Type Safety**: No `any`; respect `noUncheckedIndexedAccess`.
- **Performance**: `useMemo`/`React.memo` for expensive work; debounce search/resize; `@tanstack/react-virtual` for long lists; lazy-load non-critical routes.
- **Security**: Validate IPC payloads; never trust client-supplied SQL; use Tauri secure APIs (`@tauri-apps/plugin-fs`, `plugin-dialog`) for file access.

### **Documentation Requirements**
**Must document** (concurrently with code):
- New architectural patterns, complex state logic, schema/migration changes, any deviation from existing patterns.
**Update immediately in:**
- [`docs/DECISIONS.md`](./../docs/DECISIONS.md) — append a new `## N.` entry.
- The relevant `docs/` file (PLAN / COMPONENTS / ARCHITECTURE).
- Component/function JSDoc where non-obvious.

### **Verification Gate (every chunk, before commit)**
```
npx tsc --noEmit -p tsconfig.json     # 0 errors
npx vitest run                        # 59 tests / 17 files (frontend)
npx vite build                        # must succeed
cd src-tauri && cargo test            # 21 tests (13 integration in tests/ + 8 unit in crates/modules)
```
Ship on the **`dev`** branch, push in **verified chunks** (see `AGENTS.md`). Never commit to `main`/`master`.

### **Improvement & Debt Tracking**
- While working any file, if you find confusing/poorly-typed/deprecated code, **stop and document it**.
- Record in [`docs/DECISIONS.md`](./../docs/DECISIONS.md) (or a `docs/specs/*` note) with a short "Plan/Migration" step.
- **Never "fix and forget"** — always document the debt to preserve architectural consistency.
