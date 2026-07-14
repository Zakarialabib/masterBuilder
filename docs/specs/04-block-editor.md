# Spec — `BlockEditor` / PageBuilder

> Drag-and-drop page composition. One of Master's three builders (with
> DatabaseBuilder and CrudBuilder). Blocks serialize to JSON — the portable page
> model — the same page-builder abstraction used by the Simple-Signage / smeMaster reference patterns.

---

## 1. Overview

- **One-line purpose:** compose pages from draggable, JSON-serialized blocks using ready-made templates.
- **Why it exists:** ships a portable page model consumed across app suites; premium templates are JSON assets (delivered via phase J / R). See `docs/PLAN.md` §1.3 (PageBuilder / BlockEditor, phase E) and §4 (phase J, phase R).
- **Layer:** builder surface (frontend route), backed by the `master_modules` SDK `AssetBundle` asset pipeline.

## 2. Scope

**In scope**
- Drag-and-drop block layout (`@dnd-kit/core` + `@dnd-kit/sortable`).
- Block palette (heading/text/image/button) + ready templates (Landing, Hero + Image).
- JSON serialization + import/export of pages as `AssetBundle` assets.
- Reuse of the `props: Record<string,string>` model shared with CrudBuilder.

**Out of scope** (locked per `PLAN.md §5`)
- Multi-zone / multi-container layouts (current editor is a single vertical list).
- Theme token application — deferred to V3 (CSS vars).
- Marketplace delivery — deferred to phase R (`assets` module + billing).

## 3. Status & checklist

> Status: `done`. Phases E (drag-drop) + J (asset pipeline) are complete per `docs/PLAN.md` roadmap rows.

- [x] dnd-kit drag-and-drop reordering — `src/routes/BlockEditor.tsx` (`DndContext`, `onDragEnd` + `arrayMove`).
- [x] Block model + palette + templates (Landing, Hero + Image) — `BlockEditor.tsx` `interface Block`, `palette`, `templates`.
- [x] JSON serialization reusing `props: Record<string,string>` (same model as CrudBuilder, `docs/PLAN.md` §1.2).
- [x] Asset pipeline — `AssetBundle` import/export via `@/lib/assets` (`importBundle`/`downloadBundle`) in `BlockEditor.tsx` `onExport`/`onImportFile`.
- [ ] Blocks reference theme CSS variables — TODO below (ties to **V3** theming, `docs/PLAN.md` V3).

## 4. Architecture & contract

The editor is a self-contained React route. Blocks are plain data; dnd-kit only
reorders the `Block[]` array (`arrayMove` on `DragEndEvent`). Import/export crosses
the IPC seam via the SDK `AssetBundle` shape (`src/lib/assets.ts`), so the same
bundle format aligns with the Simple-Signage / smeMaster reference patterns.

```tsx
// src/routes/BlockEditor.tsx
interface Block {
  id: string;
  type: BlockType;            // "heading" | "text" | "image" | "button"
  props: Record<string, string>;  // shared with CrudBuilder
}
// export → AssetBundle { format, name, templates:[{ id, name, tier, blocks:[{id,kind,props,children}] }] }
```

- `addBlock` / `loadTemplate` / `updateProp` / `remove` mutate `blocks` via `setState`.
- `onExport` builds an `AssetBundle` (tier `"free"`) and calls `downloadBundle`.
- `onImportFile` reads a `File` through `importBundle` and rehydrates `blocks` from the bundle's template blocks.

## 5. Todo (next)

- [ ] **N1** — Make blocks reference theme CSS variables (`var(--accent)`, etc.) instead of hardcoded `bg-blue-600`; done when a block's style follows `Theme` tokens (see **V3**, `docs/PLAN.md` V3).
- [ ] **N2** — Template marketplace delivery via the `assets` module (phase R): done when premium JSON templates install from a remote catalog and honor phase-I entitlements.

## 6. Technical sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Route component | `BlockEditor.tsx` | `PascalCase.tsx` (`docs/NAMING-CONVENTION.md` §8) |
| Block type | `BlockType` union | `"heading" \| "text" \| "image" \| "button"` |
| Block field | `props: Record<string,string>` | shared model with CrudBuilder |
| DnD lib | `@dnd-kit/core` + `@dnd-kit/sortable` | stable combo, `docs/PACKAGES.md` §4 |
| SDK type | `AssetBundle` | `src/lib/assets.ts`; `format: 1` |
| Asset fns | `importBundle` / `downloadBundle` | frontend import/export (phase J) |
| Template tier | `free` \| `professional` \| `enterprise` | from `LicenseTier` (`docs/NAMING-CONVENTION.md` §11) |
| Templates (assets) | JSON files | premium templates = JSON assets (phase J/R) |

## 7. References

- `docs/PLAN.md` (phases E, J, R; V3 theming track)
- `docs/PACKAGES.md` (§4 `@dnd-kit` block editor; phase J asset pipeline)
- `docs/NAMING-CONVENTION.md` (TS `PascalCase.tsx`, `props` model, tiers)
- source: `src/routes/BlockEditor.tsx`, `src/lib/assets.ts`
