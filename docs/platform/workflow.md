> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# Contributor Workflow

**How / Why / When / Where** to extend `master`. Every recipe below is grounded in
code that already exists. Read [Architecture](./ARCHITECTURE.md) first.

---

## 0. Golden rule: meet at the IPC seam

> Backend logic lives in Rust (`src-tauri/src/...`), UI lives in React
> (`src/...`). They communicate **only** through specta-typed IPC commands in
> `src/bindings/internal.ts`. Never put business logic in a component.

---

## 1. Add a page / route  — *where: `src/routes/`*

**When:** you need a new screen (dashboard, settings, a module's UI).
**How:**
1. Create `src/routes/<Name>.tsx` exporting a default React component.
2. Register it in `src/App.tsx` with `react-router-dom` (e.g.
   `<Route path="/blocks" element={<BlockEditor />} />`).
3. Add a sidebar link in `src/components/shell/Sidebar.tsx`.
4. Wrap data access in a hook under `src/hooks/` using TanStack Query.

**Why this way:** routes are the unit of navigation; hooks keep IPC out of JSX;
the shell auto-renders the sidebar/navbar.

**Pros / Cons**
- ✅ Centralized nav, typed paths, query caching for free.
- ⚠️ Each route needs a matching hook; resist the urge to call `ipc.*` inline.

---

## 2. Add a module  — *where: `module-manifests/` + `src-tauri/src/...`*

**When:** you are building a new feature that should be pluggable (its own tables,
events, config), especially an infrastructure or app-essentials module.

**How (current stub):**
1. Drop `module-manifests/<id>.json` (see [Module System](./MODULE-SYSTEM.md) §2).
   Set `always_active: true` for infra that must boot active.
2. Implement its backend under a Rust module (or, in #2, as a registered handler).
3. Expose it through IPC commands in `src-tauri/src/ipc/`.
4. The Modules page (`src/routes/Modules.tsx`) shows it automatically.

**Why this way:** the manifest is the module's contract — tables/events/config are
declared once and consumed by the registry, DB, and config services.

**Pros / Cons**
- ✅ Declarative; one file describes tables + events + config + deps.
- ⚠️ Today the manifest is *documentation-only* (stub doesn't activate). Real
  activation comes in Sub-project #2 — don't rely on `module_ensure_active` yet.

---

## 3. Model / create a DB table dynamically  — *where: `src/lib/db.ts` + Database Studio*

**When:** a module or end-user needs a new table at runtime (the "create/modify
tables dynamically" brief).

**How:**
- The schema model already exists in `src/lib/db.ts`:
  - `columnSchema` (name, type `text|integer|real|blob|boolean`, nullable, primary, unique)
  - `tableSchema` (name, columns, primaryKey)
  - `sqlIdentifier(str)` — safe, quoted SQL identifier (prevents injection).
- `src/routes/DatabaseStudio.tsx` lets you add/remove columns and preview SQL.
- **Backend:** the Rust `db_create_table` command is **pending** — when added it
  will run `CREATE TABLE IF NOT EXISTS "<safe_id>" (...)` and register the table in
  the `db` module's metadata.

**Why:** runtime schema = non-developers can extend the app. `sqlIdentifier`
centralizes safety so no raw string is ever concatenated into DDL.

**Pros / Cons**
- ✅ Empowers users; central safe identifier; zod-validated model.
- ⚠️ Runtime DDL complicates migrations and static typing — keep dynamic tables
  behind the `db` module, never hand-edit schema outside it.

---

## 4. Build a page with the block editor  — *where: `src/routes/BlockEditor.tsx`*

**When:** you need a composed, template-driven page (signage layout, landing page,
CRM card) without hand-coding JSX.

**How:**
- Blocks use **@dnd-kit** drag-and-drop. Current block types: `heading`,
  `text`, `image`, `button` (each a React component in `src/components/blocks/`).
- A layout is a **JSON array** of `{ id, type, props, grid }`. Serialize/restore
  via `JSON.stringify(blockState)`.
- Ready templates ship in `src/routes/BlockEditor.tsx` (`Landing`, `Hero + Image`).
- `saveLayout()` / `loadLayout()` persist JSON (currently local; in #4 it will hit
  the `db` module).

**Why:** a block = a reusable unit; templates = instant starts; JSON = portable
across signage + SME Master.

**Pros / Cons**
- ✅ Visual, non-dev-friendly, portable JSON, ready templates.
- ⚠️ Drag-and-drop state + serialization needs discipline; keep each block
  controlled and JSON-serializable.

---

## 5. Log something  — *where: Rust `tracing` / `src/lib/log.ts`*

**When:** you need observability from backend or frontend.

**How:**
- **Backend (Rust):** `info!`, `warn!`, `error!` are mirrored into the in-memory
  ring buffer automatically.
- **Frontend:** `console.error` is forwarded to Rust via `ipc.logEvent` (see
  `src/lib/log.ts` `initLogSink`).
- View live in `src/routes/Logs.tsx` (polls `ipc.logRecent`, 1000-entry cap).

**Why:** one pipeline, both sides, inspectable in-app without devtools.

**Pros / Cons**
- ✅ Single ring buffer, no external log infra, frontend errors visible too.
- ⚠️ In-memory only — add file/remote sink in #3 if you need persistence.

---

## 6. Run background work  — *where: `src-tauri/src/queue/`*

**When:** a task should run off the UI thread (sync, export, AI generation).

**How:** `ipc.queueEnqueue(item)` / `ipc.queuePending()` exist as a **stub**.
Real worker execution lands in Sub-project #3.

**Pros / Cons**
- ✅ Clean off-UI execution model when wired.
- ⚠️ Not functional yet — don't depend on it.

---

## 7. Fetch external content (CORS-free)  — *where: `src-tauri/src/network.rs`*

**When:** the frontend needs a third-party URL that would hit CORS in a browser.

**How:** `ipc.proxyContent({ url, etag })` fetches server-side and returns
`{ body, etag }` (ETag-style caching). Used as the model for sidecar comms later.

---

## 8. Decision matrix — which mechanism when?

| I need to… | Use | Notes |
|------------|-----|-------|
| show a new screen | **route** (§1) | always pair with a hook |
| add a pluggable feature | **module manifest** (§2) | real activation in #2 |
| store new structured data | **dynamic table** via `db` (§3) | safer than ad-hoc SQLite |
| compose a visual page | **block editor** (§4) | JSON-serializable blocks |
| observe behavior | **logging** (§5) | Rust `tracing` + frontend `console` |
| do heavy/off-UI work | **queue** (§6) | stub until #3 |
| fetch a CORS-blocked URL | **network proxy** (§7) | ETag caching built-in |

## 9. Pros / Cons of the workflow overall

| Pros | Cons |
|------|------|
| Clear seams → predictable where-code-goes | Two state systems (Zustand + Query) to learn |
| specta removes type drift between Rust/TS | Generated bindings are gitignored (regenerate on build) |
| Manifest-driven modules → low-friction features | Module activation is stubbed until #2 |
| Dynamic tables + block editor → user extensibility | Runtime schema/JSON needs guardrails |
