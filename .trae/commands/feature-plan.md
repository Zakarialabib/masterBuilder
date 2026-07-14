---
description: Plan a multi-layer feature across React → Tauri IPC → Rust backend
argument-hint: <feature-name> [description]
---

## Feature Planning: ${1:-unnamed}

Description: $ARGUMENTS

### Process

Follow the Step Phase Funnel from project rules (`.trae/rules/project_rules.md`):

1. **READ** — Ingest context from these layers:
   - `docs/ARCHITECTURE.md` for the three-layer model (React 19 → TS IPC layer → Tauri v2 + Rust)
   - `docs/PLAN.md` for the roadmap / current phase
   - `src/bindings/internal.ts` for the IPC type contract (camelCase wrappers)
   - `src-tauri/src/ipc/mod.rs` for registered Rust command patterns
   - `src/routes/` and `src/components/` for frontend patterns
   - Relevant `docs/specs/*` entry if one exists

2. **ANALYZE** — Map impact across layers:
   - **Rust backend**: New commands in `src-tauri/src/ipc/mod.rs`? New DB migrations/DDL in `src-tauri/src/db/`? New events via the EventBus in `src-tauri/src/automation/`?
   - **Type bridge**: Wrapper to add to `src/bindings/internal.ts` (camelCase ⇄ Rust `snake_case`)
   - **Frontend**: New hooks in `src/hooks/`? New components (`src/components/*`, `src/components/ui/*`)? New page in `src/routes/*` + a `<Route>` in `src/App.tsx`? New Zustand slice in `src/stores/`?
   - **Cross-cutting**: Offline handling? Error + loading + empty states? Lifecycle/permission changes? (i18n/RTL are **not yet adopted** — optional)

3. **THINK** — Detailed implementation plan:
   - File-by-file changes needed (new files + modifications)
   - Dependencies to add (npm, Cargo, Tauri plugins)
   - Migration path (backward compatibility, offline-safe)
   - Test strategy (colocated `*.test.ts(x)` for frontend; `#[test]` in `crates/modules` or `src-tauri/tests/` for Rust)

4. **RECHECK** — Validate against existing patterns:
   - Do new commands follow `#[tauri::command]` + registration in `ipc/mod.rs` **and** a wrapper in `bindings/internal.ts`?
   - Do new components follow existing component patterns (PageHeader + Card + EmptyState)?
   - Are types consistent across the IPC boundary (camelCase ↔ snake_case)?

### Output
```markdown
## Feature Plan: <name>

### Impact Map
| Layer | Files | Change Type |
|-------|-------|------------|
| Rust | src-tauri/src/ipc/mod.rs | New/Modify |
| IPC | src/bindings/internal.ts | Modify |
| Frontend | src/routes/... | New/Modify |

### Implementation Order
1. ...
2. ...

### Risks
- ...
```
