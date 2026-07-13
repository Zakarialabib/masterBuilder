# Compatibility — moving code between projects

Master exists so code moves between your projects with minimal rewrites. This document
records the **stack decisions** and the **divergence points** so an agent knows what
transfers cleanly and what needs adaptation.

---

## 1. Sibling stacks (verified 2026-07-13)

| Project        | Framework | Styling        | Router               | State        | Notes |
|----------------|-----------|---------------|----------------------|-------------|-------|
| **Master**     | React 19  | Tailwind 4    | react-router-dom v7  | Zustand + TanStack Query | this skeleton |
| **Simple-Signage** | React 19 | Tailwind 4 | react-router-dom v7 | Zustand + TanStack Query | also uses `@tanstack/react-query` |
| **smeMaster / smemaster** | React 19 | Tailwind 4 | @tanstack/react-router v1 | Zustand + TanStack Query | TipTap editor, @xyflow |
| **camcontrol** | **SolidJS** | Tailwind 4 | @solidjs/router | (Solid stores) | OUT OF SCOPE unless converted to React |

### Key implication
- React components/hooks from **Simple-Signage** and **smeMaster** transfer to Master with
  near-zero change (same React 19 + Tailwind 4 + Zustand + TanStack Query).
- **Router difference**: Simple-Signage uses `react-router-dom` v7; smeMaster uses
  `@tanstack/react-router` v1. Master uses `react-router-dom` v7 (the simpler, more common
  one). smeMaster route files need a light wrapper to port, but page *components* are reusable.
- **camcontrol is SolidJS** — excluded. Converting it to React would be a separate effort.

## 2. What transfers cleanly

- UI components (Tailwind utility classes, lucide icons, dnd-kit).
- Zustand stores and TanStack Query hooks.
- Rust modules that depend only on `master-modules` SDK (no app-specific Tauri crates).
- The `signage-source-sdk` (`sdk/signage-source-sdk/`) — already standalone TS, reusable as-is.
- Block-editor JSON pages — portable page model.

## 3. What needs adaptation

- IPC: Simple-Signage/smeMaster use `tauri-specta` generated bindings; Master uses
  hand-maintained `src/bindings/internal.ts`. When porting a command, add it to the manual
  bindings (see `DEVELOPER-GUIDE.md §2`).
- Router: wrap smeMaster `@tanstack/react-router` route files for `react-router-dom`.
- App-specific modules (CRM contacts, signage channels) become Master `app`-classified
  modules selected via `AppConfig.active_suite`.

## 4. Decisions that protect portability

- **React 19 + Tailwind 4** chosen over the older plan's React 18 + Mantine v7 (see `DECISIONS.md`).
- **No UI component library** (no Mantine) — raw Tailwind keeps components portable.
- **Hand-maintained IPC bindings** — no generator lock-in; explicit contract.
- **Shared `master-modules` SDK** — module manifests/traits identical across apps.
- **WAL SQLite pool** — same DB strategy as siblings; dynamic schema path ready.
