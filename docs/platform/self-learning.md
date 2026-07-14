> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# Self-learning knowledge base

Master reads its own `docs/*.md` at runtime so the app "learns" from the
decisions and roadmap accumulated across sessions — directly serving the
"autonomous, self-learning from memory" goal.

## How it works

- `docs_list` IPC — returns basenames of every `docs/*.md`.
- `docs_read(name)` IPC — returns the file contents. **Sandboxed**: only a
  basename ending in `.md` is accepted, so path traversal is impossible.
- `KnowledgeDrawer` (`src/components/docs/KnowledgeDrawer.tsx`) — a slide-in
  panel that lists the docs, lets you search, and renders the selected doc.
  Open with **⌘? / Ctrl?** or the header book button.

## Why this is "self-learning"

The knowledge base is the same `DECISIONS.md` / `PLAN.md` the team writes as it
builds. Surfacing those files in-app means the running app reflects the latest
design rationale and roadmap without a rebuild — and future commits that add a
decision automatically become available in the drawer.

## Tauri note

In dev, `docs_dir()` resolves the repo `docs/`. In release, copy `docs/` into
the bundled resources (or point `docs_dir` at the resource dir) so the KB ships
with the app.
