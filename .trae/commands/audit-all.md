---
description: Full project health check — TypeScript, Rust, lint, tests
tools: Read, RunCommand, GetDiagnostics
---

## Master Full Audit

Run all quality checks across the entire stack:

1. **Frontend TypeScript**: `npx tsc --noEmit` — type errors
2. **Frontend lint**: `npx eslint src --max-warnings=0`
3. **Frontend tests**: `npx vitest run` — currently **59 tests / 17 files**
4. **Frontend build**: `npx vite build` — bundle must succeed
5. **Rust check**: `cd src-tauri && cargo check` — compilation errors
6. **Rust clippy**: `cd src-tauri && cargo clippy -- -D warnings` — lint
7. **Rust tests**: `cd src-tauri && cargo test` — **21 tests** (13 integration in `src-tauri/tests/` + 8 unit in `crates/modules/src/`)
8. **LSP diagnostics**: Check all open files for LSP errors

Report results in this format:
```
## Audit Results
- TypeScript: ✅ PASS / ❌ FAILED (N errors)
- Frontend lint: ✅ PASS / ❌ FAILED (N warnings)
- Frontend tests: ✅ PASS / ❌ FAILED (N failures)
- Frontend build: ✅ PASS / ❌ FAILED
- Rust check: ✅ PASS / ❌ FAILED (N errors)
- Rust clippy: ✅ PASS / ❌ FAILED (N warnings)
- Rust tests: ✅ PASS / ❌ FAILED (N failures)
- LSP: ✅ CLEAN / ❌ HAS ISSUES
```

If any check fails, list the first 3 errors with file paths and suggested fixes.
Do NOT auto-fix — this is a diagnostic command.
