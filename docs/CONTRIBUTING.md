# Contributing to Master

Thanks for working on Master! This guide gets you productive in 5 minutes.

---

## 1. Read these first

1. [README.md](./README.md) — what Master is + project layout
2. [ROADMAP.md](./ROADMAP.md) — what's done, what's next, which spec to pick up
3. [AGENTS.md](./AGENTS.md) — multi-agent orchestration (roles, ownership, gates)
4. [NAMING-CONVENTION.md](./NAMING-CONVENTION.md) — read before naming anything

## 2. Set up your environment

```powershell
# Prerequisites
# - Node.js 20+ (use .nvmrc if present)
# - Rust stable (rustup)
# - npm 10+

# Install
npm install

# Run (frontend + Tauri host)
npm run dev          # frontend only (browser, mock IPC)
npm run tauri        # full Tauri desktop window (Rust + webview)
```

## 3. Verification gate (run before every commit)

```powershell
npx tsc --noEmit -p tsconfig.json     # 0 type errors
npx vitest run                        # all frontend tests pass
npx vite build                        # bundle builds successfully
cd src-tauri && cargo test            # all Rust tests pass
```

Ship on the **`dev`** branch. Push in verified chunks. Never commit to `main`/`master`.

## 4. Architecture in one paragraph

Master is a **three-layer** app: **React 19 UI** → **TypeScript IPC layer** (`src/bindings/internal.ts`) → **Tauri v2 + Rust backend** (`src-tauri/`). A Tauri-free SDK crate (`crates/modules/`) holds the shared engine (module trait, capability bus, event bus, state machine) consumed by the host and sidecars. Modules are discovered by scanning `module-manifests/*.json` and driven through a real state machine.

→ Full details: [ARCHITECTURE.md](./ARCHITECTURE.md)

## 5. The IPC contract (the one rule that always holds)

Frontend **never** calls raw `invoke()`. It imports `ipc` from `@/bindings/internal` and calls typed wrappers. Rust commands live in `src-tauri/src/ipc/mod.rs`.

Adding a new capability = **two coordinated edits**:

1. Add `#[tauri::command]` in `src-tauri/src/ipc/mod.rs` + register in `lib.rs`
2. Add the matching camelCase wrapper in `src/bindings/internal.ts`

Example: Rust `modules_list` ⇄ TS `ipc.modulesList()`.

Never leave them mismatched.

## 6. Styling rules

- Design tokens are **raw hex CSS vars** in `src/styles/globals.css` (`--surface: #141417`, `--accent: #8b5cf6`).
- Consume via Tailwind arbitrary values: `bg-[var(--surface)]`, `text-[var(--text)]`.
- **No** `hsl(var(--…))` — that's a different project's convention.
- **No hardcoded colors** (`#fff`, `rgb(...)`) inside components.
- i18n is scaffolded (`src/lib/i18n.ts`) but **not yet adopted** — plain English strings are fine.
- RTL is **not yet adopted** — physical `left`/`right` is fine.

## 7. Every page follows the same shape

```
PageHeader (title + icon + description + meta + actions)
  └─ Card
       └─ content (table, form, empty state)
       └─ EmptyState (when no data — with a "next step" action)
```

Use `PageHeader` + `Card` + `EmptyState` from `src/components/ui/`. See [COMPONENTS.md](./COMPONENTS.md) for the full primitive catalog.

## 8. Module operations UX contract

Every module flow (install, start, stop, restart, import) shows:
- A **progress bar** (staged steps with messages)
- A **try-catch toast** (`notify.progress` → `notify.success` / `notify.error`)

See `src/stores/notifications.ts` + `src/components/ui/Toaster.tsx`.

## 9. Working with agents

If you're running multi-agent sessions, read [AGENTS.md](./AGENTS.md) first. Key rules:
- Each agent owns **one disjoint file set** (no shared-file overlap)
- Single-owner files (`internal.ts`, `ipc/mod.rs`, `use*` hooks, `stores/*`) are only touched by the orchestrator or a serialized Rust agent
- Agents self-verify (`tsc` + `vitest` + `vite build`) but **never commit or push**
- The orchestrator runs the gate, commits in chunks, and pushes

## 10. Documenting decisions

When you make a significant architecture change, append a `## N.` entry to [DECISIONS.md](./DECISIONS.md) with:
- The decision (what)
- The rationale (why)
- The verification gate result (tsc / vitest / cargo test)

Never "fix and forget" — always document the debt to preserve architectural consistency.
