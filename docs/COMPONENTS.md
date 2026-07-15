# Components

The reusable, theme-aware component library. Every component reads design
tokens as CSS variables (`--surface`, `--border`, `--text`, `--accent`, …) so
it adapts instantly to the active theme (see `docs/platform/theming.md`). Theming is set
by `ThemeProvider`; switching accent/mode/surface in the header restyles every
component with zero re-render of the components themselves.

## Data

- `DataTable` (`components/data/DataTable.tsx`) — generic grid: client-side
  sort, inline edit via `EditableCell`, per-row add/delete, loading + empty
  states. Data-source agnostic.
- `EditableCell` (`components/data/EditableCell.tsx`) — inline edit primitive
  (input + Enter/Esc commit/cancel). Backs every editable `DataTable` column.
- `ModelTable` (`components/data/ModelTable.tsx`) — `DataTable` bound to a
  runtime table through the `db_*` capability-bus; "Add row" opens `ModelForm`.
- `ModelForm` (`components/data/ModelForm.tsx`) — create/edit form auto-built
  from a `ModelDef` (required + numeric validation, type coercion).
- `validation` (`components/data/validation.ts`) — schema-driven validation engine:
  `FieldSchema` / `FieldType` (incl. `repeatable` for nested sub-records like invoice line
  items or a module's `config_fields`), plus `validateAll` / `validateFieldValue` /
  `coerceValue`. Single source of truth for every record form.
- `ValidatedForm` (`components/data/ValidatedForm.tsx`) — canonical schema-driven record form;
  inline per-field + top banner errors, try/catch onSubmit.
- `ValidatedField` (`components/data/ValidatedField.tsx`) — single control with inline validation
  feedback; renders `repeatable` sub-records via `RepeatableField` (add/remove items, live
  per-sub-field errors).
- `ModuleRecordForm` (`components/data/ModuleRecordForm.tsx`) — add/edit-record modal wrapping
  `ValidatedForm` in `Modal` chrome; shared by every module page.

## UI primitives

- `Modal` (`components/ui/Modal.tsx`) — overlay dialog; ESC / outside-click /
  X close; framer-motion slide-fade.
- `ConfirmDialog` (`components/ui/ConfirmDialog.tsx`) — confirm/cancel built on
  `Modal`. Used for destructive actions (row delete, drop table).
- `DataList` (`components/ui/DataList.tsx`) — generic selectable list (used for
  the DatabaseStudio table picker).
- `SegmentedControl` (`components/ui/SegmentedControl.tsx`) — pill toggle group
  (used for Dashboard module-status filter).
- `PageHeader` (`components/ui/PageHeader.tsx`) — canonical page heading
  (title + icon + description + meta badges + right-aligned actions + optional
  secondary row). Every route uses it so users always know where they are and
  what they can do, even on an empty page.
- `Card` (`components/ui/Card.tsx`) — flexible themed card w/ header + actions.
- `EmptyState` (`components/ui/EmptyState.tsx`) — centered empty/placeholder.
- `Skeleton` (`components/ui/Skeleton.tsx`) — loading placeholder.
- `PageTransition` / `Stagger*` (`components/ui/`) — framer-motion route +
  list transitions; honor reduced-motion.

## Shell

- `AppShell` — sidebar nav + header (ThemeSwitcher, KnowledgeDrawer button).
- `CommandPalette` (`components/shell/CommandPalette.tsx`) — ⌘K keyboard nav.
- `KnowledgeDrawer` (`components/docs/KnowledgeDrawer.tsx`) — self-learning KB
  (reads `docs/*.md` at runtime; ⌘?).

## Conventions

- New components go in `components/<area>/`, named `PascalCase.tsx`, with a
  co-located `PascalCase.test.tsx` (Vitest + RTL). Import via the `@/` alias.
- Use only theme tokens for color; never hardcode hex in component markup.
- Keep components dependency-light; compose primitives rather than widen one.
