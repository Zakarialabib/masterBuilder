# Master

> A portable, modular business-app core built on **Tauri v2 + Rust + React 19 + Tailwind 4**.
> Features ship as *modules* that plug into one core; the same module runs embedded, as a sidecar, or standalone.

---

## Quick Start

```powershell
# Frontend
npm install
npm run dev

# Backend (Tauri host)
cd src-tauri
cargo run dev

# Verification gate
npx tsc --noEmit       # 0 errors
npx vitest run          # 59 tests / 17 files
npx vite build          # must succeed
cd src-tauri && cargo test   # 21 tests
```

---

## Where to Go Next

| You want to… | Read this |
|---|---|
| **Understand the project** | [ARCHITECTURE.md](./ARCHITECTURE.md) — three-layer model, boot sequence, core concerns |
| **See what's done & what's next** | [ROADMAP.md](./ROADMAP.md) — phase status, next spec to work on |
| **Build/extend the app** | [DEVELOPER-GUIDE.md](./DEVELOPER-GUIDE.md) — IPC contract, command list, gotchas |
| **Add a new module** | [modules/module-system.md](./modules/module-system.md) + [NAMING-CONVENTION.md](./NAMING-CONVENTION.md) |
| **Run multi-agent sessions** | [AGENTS.md](./AGENTS.md) — roles, ownership map, verification gate |
| **See architecture decisions** | [DECISIONS.md](./DECISIONS.md) — 39 numbered ADRs with rationale |
| **Browse UI primitives** | [COMPONENTS.md](./COMPONENTS.md) — living catalog |
| **Contribute** | [CONTRIBUTING.md](./CONTRIBUTING.md) |

---

## Project Layout

```
master/
├── src/                     # React 19 + TypeScript frontend
│   ├── routes/              # One file per page (Dashboard, Modules, Database, …)
│   ├── components/          # ui/ (primitives), shell/, data/, modules/, theme/
│   ├── hooks/              # useHealth, useModules, useDatabase, useAutomation, …
│   ├── stores/             # Zustand: ui, session, notifications
│   ├── bindings/internal.ts  # ← The IPC contract (hand-maintained TS wrappers)
│   └── styles/globals.css   # Design tokens (raw hex CSS vars)
├── src-tauri/               # Tauri v2 Rust host
│   └── src/
│       ├── ipc/mod.rs      # ← All #[tauri::command] functions
│       ├── db/             # SQLite via sqlx (dynamic DDL + migrations)
│       ├── auth/           # Auth provider + sessions
│       ├── modules/        # Module registry / lifecycle
│       └── automation/    # Event bus, rules, webhooks
├── crates/modules/         # Tauri-free reusable SDK (shared by host + sidecars + siblings)
├── module-manifests/       # JSON module manifests (crm.json, display.json, …)
├── sdk/signage-source-sdk/ # Standalone signage SDK (Rust)
├── docs/                   # ← You are here
└── .trae/                  # Agent harness (rules/ + commands/)
```

---

## The Three Builders

Master's value is three composable builders. Each is self-contained and reusable.

| Builder | What it does | Status |
|---------|--------------|--------|
| **DatabaseBuilder** | Dynamic DDL + CRUD grid | ✅ done |
| **CrudBuilder** | Auto CRUD UI + API from any table | ✅ done (V2 done) |
| **BlockEditor** | Drag-drop page composition, JSON blocks | ✅ done |
| **Dynamic Model** | One `ModelDef` → table + CRUD form + query API + permission hook | ✅ done |

---

## Module System

A module implements the `Module` trait (`id` / `start` / `stop`), is discovered by scanning
`module-manifests/<id>.json`, and is driven through a real state machine. It can run
**embedded** (in-process), as a **sidecar** (separate binary, JSON-lines over stdio), or
**standalone**. Capabilities are deny-by-default; the `EventBus` fans events to webhooks and
automation rules.

→ [modules/module-system.md](./modules/module-system.md), [specs/01-module-system.md](./specs/01-module-system.md)

---

## License

MIT (see `LICENSE` file in project root).
