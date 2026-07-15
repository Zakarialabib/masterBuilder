# Prompting Guide — How to Fill Master From Existing Assets

> **Purpose:** Give any AI agent (or human) the exact prompts to scaffold new
> module pages, block components, and CRUD surfaces from what Master already
> has — manifests, SDK, and sibling-app reference patterns.

---

## 1. What you have

| Asset                                  | Location                                                                                                        | What it gives you                                                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **62 module manifests**                | `module-manifests/*.json`                                                                                       | Each has `id`, `name`, `tables`, `events`, `config_fields`, `dependencies`, `feature_flags` — enough to scaffold a full page |
| **Tauri-free SDK**                     | `crates/modules/src/`                                                                                           | Module trait, capability bus, event bus, state machine, query engine, manifest loader                                        |
| **IPC contract**                       | `src/bindings/internal.ts`                                                                                      | Every `ipc.*` call the frontend can make (typed)                                                                             |
| **UI primitives**                      | `src/components/ui/`                                                                                            | `PageHeader`, `Card`, `Modal`, `SegmentedControl`, `DataList`, `EmptyState`, `ConfirmDialog`, `Toaster`                      |
| **Hooks**                              | `src/hooks/`                                                                                                    | `useDatabase` (tables/rows/insert/update/delete), `useModules`, `useAutomation`, `useModels`, `useHealth`, `useConfig`       |
| **Routes**                             | `src/routes/`                                                                                                   | One file per page — Dashboard, Modules, DatabaseStudio, CrudBuilder, ModelBuilder, Automation, BlockEditor, Logs, Settings   |
| **Sibling apps (read-only reference)** | `/c/laragon/www/smemaster/` (CRM/mail/invoicing), `/c/laragon/www/simple-signage/` (displays/playlists/cameras) | Real-world UX patterns (read-only reference — do not port code back)                                                         |

---

## 2. Prompting patterns

### Pattern A — Scaffold a module page from a manifest

```
Read `module-manifests/<id>.json`. Using its `tables`, `events`, and
`config_fields`, create `src/routes/<Name>.tsx` that:

1. Uses PageHeader (title = manifest.name, description = manifest.description,
   icon from lucide-react matching the module's domain).
2. For each table in manifest.tables, renders a Card with:
   - A DataTable bound to useQueryRows({ table: <name> })
   - An "Add" button → inline form (Modal) with useInsertRow
   - Edit (pencil) + Remove (trash) + Reset (rotate-ccw) on each row
3. For each event in manifest.events, shows a pill in a "Events" section.
4. For each config_field in manifest.config_fields, renders an input in a
   "Settings" card.
5. Empty state with "Create your first <entity>" when no rows.
6. Add a `<Route>` in `src/components/ui/AnimatedRoutes.tsx` + a nav entry in `AppShell.tsx`.

Follow the page shape: PageHeader → Card → content → EmptyState.
Use design tokens: bg-[var(--surface)], text-[var(--text)].
Go through ipc.* — never raw invoke().
```

### Pattern B — Add a block type to the BlockEditor

```
Read `src/routes/BlockEditor.tsx`. Add a new block type "<type>" to:
1. The BlockType union + palette array (with a lucide-react icon).
2. The `mkBlock` default props factory.
3. The SortableBlock render switch (edit mode: inputs; preview mode: rendered output).
4. The BlockPreview render switch (preview mode: how it looks to the end user).
5. At least one template that uses the new block.

The block must have: edit (inline inputs), remove (trash button),
reset (revert to default props), and a live preview rendering.
```

### Pattern C — Adapt a feature from a sibling reference app

```
Read `/c/laragon/www/<sibling-app>/src/<feature>/` to understand the UX.
Create the equivalent in Master at `src/routes/<Feature>.tsx` using:
- Master's IPC layer (ipc.*) instead of the sibling's direct API calls
- Master's UI primitives (PageHeader, Card, Modal, etc.) instead of the
  sibling's component library
- Master's design tokens (var(--surface), var(--accent)) instead of
  the sibling's color system
- Master's hooks (useDatabase, useModules, etc.) instead of the
  sibling's data layer

Keep the UX flow but adapt the implementation to Master's architecture.
Every entity must have edit, remove, and reset.
```

### Pattern D — Add edit/remove/reset to an existing page

```
Read `src/routes/<Page>.tsx`. For every entity in the page (rows, rules,
webhooks, blocks, etc.), add:
1. EDIT — an inline edit mode or a Modal form with useUpdateRow/useSave*
2. REMOVE — a trash button with ConfirmDialog + useDeleteRow/useDelete*
3. RESET — a rotate-ccw button that reverts the entity to its default state
   (or clears all local state)

Pattern for a row action bar:
  [✏️ Edit] [🗑️ Remove] [↺ Reset]

Use ConfirmDialog for destructive actions.
Show a toast on success/failure.
```

---

## 3. The 5 example modules to build

These five showcase every suite and every builder pattern:

| #   | Module        | Manifest         | Suite   | What it demonstrates                                      |
| --- | ------------- | ---------------- | ------- | --------------------------------------------------------- |
| 1   | **Contacts**  | `contacts.json`  | CRM     | DataTable CRUD + search + edit/remove/reset per row       |
| 2   | **Tasks**     | `tasks.json`     | CRM     | Kanban board (drag between columns) + edit/remove/reset   |
| 3   | **Display**   | `display.json`   | Signage | Grid of display cards + status + edit/remove/reset        |
| 4   | **Playlist**  | `playlist.json`  | Signage | Drag-drop content scheduler + edit/remove/reset           |
| 5   | **Invoicing** | `invoicing.json` | CRM     | Invoice builder (line items + totals) + edit/remove/reset |

Each follows Pattern A above.

---

## 4. Block editor components to add

| Block type | Icon         | Props                | Preview renders               |
| ---------- | ------------ | -------------------- | ----------------------------- |
| `heading`  | Heading      | text, level (h1-h6)  | `<h1-h6>{text}</h1-h6>`       |
| `text`     | Type         | text, align          | `<p class="align">{text}</p>` |
| `image`    | Image        | src, alt, rounded    | `<img>` with object-fit       |
| `button`   | Square       | text, href, variant  | `<a>` styled button           |
| `divider`  | Minus        | style (solid/dashed) | `<hr>`                        |
| `spacer`   | MoveVertical | height (px)          | empty div with height         |
| `card`     | SquareStack  | title, body, image   | composed card layout          |
| `video`    | Video        | src, poster          | `<video>` element             |
| `columns`  | Columns      | count (2/3)          | responsive grid               |
| `stat`     | BarChart     | label, value, icon   | metric card                   |

Every block has: edit (inline), remove (trash), reset (revert), duplicate (copy).

---

## 5. The "edit / remove / reset" contract

Every entity in Master (rows, blocks, rules, webhooks, tables, modules, config
flags) must expose three actions:

| Action     | Icon        | Behavior                                                             |
| ---------- | ----------- | -------------------------------------------------------------------- |
| **Edit**   | ✏️ Pencil   | Opens inline edit or Modal form; saves via `useUpdateRow`/`useSave*` |
| **Remove** | 🗑️ Trash    | Shows `ConfirmDialog`; deletes via `useDeleteRow`/`useDelete*`       |
| **Reset**  | ↺ RotateCcw | Reverts to default state (clears local state, or restores defaults)  |

For collections (all blocks, all rows), add a **Reset All** button in the
PageHeader actions that clears everything after confirmation.

---

## 6. Agent brief template for a module page

```
ROLE: leaf agent
SCOPE: Build the <Module> page
OWNED FILES: src/routes/<Name>.tsx (new), src/components/ui/AnimatedRoutes.tsx (add Route only)
READ-ONLY: src/hooks/*, src/bindings/internal.ts, src/components/ui/*
TASK:
1. Read module-manifests/<id>.json for the module's tables, events, config_fields.
2. Create src/routes/<Name>.tsx:
   - PageHeader (title, description, icon, meta badges, actions)
   - For the primary table: DataTable + Add form (Modal) + Edit/Remove/Reset per row
   - For events: pills section
   - For config_fields: Settings card with inputs
   - Empty state when no data
3. Add a `<Route path="/<name>" element={<Name/>}>` in `src/components/ui/AnimatedRoutes.tsx`
4. Add a nav entry in `AppShell.tsx` (icon from lucide-react)
VERIFICATION: npx tsc --noEmit 0; npx vite build ok
CONSTRAINTS: no commit/push; use ipc.* not invoke(); use var(--*) tokens
RETURN: summary of changes
```
