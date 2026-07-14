---
description: Review React/TypeScript code — typecheck, lint, tests, accessibility, design tokens
argument-hint: <file-pattern>
---

## Frontend Code Review

Focus on: `$ARGUMENTS`

### Steps

1. **Read the target files** specified (or last modified `.tsx`/`.ts` files if no arguments)
2. **Run `npx tsc --noEmit`** — report any type errors
3. **Run `npx eslint src --max-warnings=0`** — report any lint warnings
4. **Run `npx vitest run`** — report any failing tests (currently 59/17; do not fix)
5. **Quality checklist**:
   - No `any` types — use proper TypeScript generics; respect `noUncheckedIndexedAccess`
   - **Design tokens**: no hardcoded colors (`#fff`, `rgb(...)`); use `var(--*)` tokens via Tailwind arbitrary values (`bg-[var(--surface)]`, `text-[var(--text)]`). Tokens are defined in `src/styles/globals.css`.
   - **Loading / error / empty states** handled for all async operations (routes use `PageHeader` + `Card` + `EmptyState`)
   - **IPC**: no raw `invoke()` — all backend calls go through `ipc` from `@/bindings/internal`
   - Accessibility: semantic HTML, keyboard nav, ARIA labels on icon buttons, focus management
   - `useEffect` cleanup + Tauri `listen()` unsubscribes present
   - No unused imports (respect `noUnusedLocals`)
   - **i18n/RTL**: react-i18next is scaffolded (`src/lib/i18n.ts`) but **not yet adopted** — do not require `t()` or logical `ms-*`/`me-*` props yet
6. **Pattern check**: naming matches 3 nearest sibling files; pages live in `src/routes/*`, shared UI in `src/components/ui/*`, domain components in `src/components/*`, hooks in `src/hooks/*`

### Output format
```
## Frontend Review: <pattern>
- TypeScript: ✅ / ❌ N errors
- Lint: ✅ / ❌ N warnings
- Tests: ✅ / ❌ N failures
- Quality: ✅ / ⚠️ N issues
- Accessibility/tokens: ✅ / ⚠️ N issues

### Issues found:
1. [SEVERITY] file:line — description
```

Do NOT auto-fix. This is a review command.
