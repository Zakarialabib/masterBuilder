---
description: Compare docs/ against the actual source tree and flag drift (stale paths, missing/renamed symbols, unimplemented claims)
argument-hint: <doc-or-area, e.g. "DECISIONS.md" or "ipc">
tools: Read, Grep, Glob, SearchCodebase, RunCommand, GetDiagnostics
---

## Compare Docs ↔ Source Code

Goal: verify that `docs/` still matches reality in `src/`, `src-tauri/`, and
`crates/modules/`. Flag drift so the harness and roadmap don't mislead agents.

Target area: `$ARGUMENTS` (or the whole repo if empty).

### Steps

1. **Load the doc side.** Read the target doc(s) — typically `docs/PLAN.md`
   (roadmap), `docs/DECISIONS.md` (decisions), `docs/COMPONENTS.md` (primitives),
   `docs/ARCHITECTURE.md`, or any `docs/specs/*`.
2. **Extract concrete claims** that are checkable against code:
   - File paths (e.g. `src/bindings/internal.ts`, `src-tauri/src/ipc/mod.rs`).
   - Symbol names (commands like `modules_list`, hooks like `useModules`,
     components like `PageHeader`).
   - "Done / implemented / shipped" status claims.
   - Test counts (frontend `npx vitest run` → currently **59** tests / 17 files;
     Rust `cargo test` → verify live).
3. **Verify against source:**
   - `Glob`/`Grep` for each claimed path/symbol in `src/`, `src-tauri/src/`,
     `crates/modules/`.
   - For IPC claims, cross-check `src-tauri/src/ipc/mod.rs` (Rust command) against
     `src/bindings/internal.ts` (TS wrapper) — names must correspond
     (`modules_list` ⇄ `ipc.modulesList()`).
   - For "implemented" claims, confirm the code actually exists (not just a stub /
     `todo!()` / `unimplemented!()`).
4. **Classify each finding:**
   - ✅ **match** — doc agrees with code.
   - ⚠️ **stale path** — doc points at a file that moved/renamed (e.g. the old
     `docs/01-ARCHITECTURE/` or `src/features/*` that don't exist here).
   - ⚠️ **unimplemented** — doc says done but code is a stub or missing.
   - ⚠️ **drifted symbol** — command/hook/component renamed or removed.
5. **Report** (do NOT auto-edit docs unless asked):

```
## Doc/Source Drift: <area>
- ✅ docs/PLAN.md §4 V2 — CrudBuilder exists at src/routes/CrudBuilder.tsx
- ⚠️ stale path: project_rules.md links docs/01-ARCHITECTURE/… (not present; use docs/ARCHITECTURE.md)
- ⚠️ unimplemented: DECISIONS §30 claims db_import shipped — no Rust command found
- ⚠️ drifted symbol: docs/COMPONENTS.md lists `Toast` but component is `Toaster`

### Suggested fixes
1. …
```

If the user passed a specific area, scope the report to it. Otherwise cover
`docs/PLAN.md`, `docs/DECISIONS.md`, `docs/COMPONENTS.md` against current source.
