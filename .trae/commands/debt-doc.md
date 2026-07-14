---
description: Document technical debt or deprecations found during work
argument-hint: <type: backend|frontend|general> [summary]
---

## Document Technical Debt

Type: `$1`
Details: $ARGUMENTS

### Steps

1. **Read the relevant doc to append to**:
   - `backend` / `frontend` / `general` → all debt is recorded in [`docs/DECISIONS.md`](../../docs/DECISIONS.md)
     (the project's single architecture-decision log; there is no `docs/02-BACKEND/` or `docs/03-FRONTEND/` here).
   - For a feature-scoped note, you may instead create `docs/specs/<feature>.md`.
2. **Append a `## N.` decision entry** (increment the last number) with this format:
   ```markdown
   ## N. <Brief Title> (YYYY-MM-DD)

   - **File**: `path/to/file.rs` or `path/to/Component.tsx` (line N)
   - **Severity**: WARNING / INFO
   - **Issue**: What is wrong or deprecated
   - **Plan**: How to fix it in the future
   - **Found during**: Context of how this was discovered
   ```
3. **Confirm the update** by reading the file back.

This is a documentation-only command. Do NOT fix the debt — just record it
(see `project_rules.md` → "Improvement & Debt Tracking").
