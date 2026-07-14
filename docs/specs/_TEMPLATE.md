# Spec template — `<component>`

> Copy this file to `docs/specs/NN-<component>.md` and fill every section.
> Every spec has four mandatory parts: **Overview**, **Status & checklist**,
> **Todo (next)**, and **Technical sheet**. Keep it grounded in code, not prose.

---

## 1. Overview

- **One-line purpose:** what this component is for.
- **Why it exists:** the problem it solves; link the phase in `PLAN.md`.
- **Layer:** where it sits (core / builder / module / sdk / dx).

## 2. Scope

**In scope**
- bullet

**Out of scope** (locked per `PLAN.md §5`)
- bullet

## 3. Status & checklist

> Status: `done` | `next` | `in-progress`. Copy the phase row from `PLAN.md`.

- [x] Concrete done item (code-verified: `path/to/file.rs`)
- [x] Another done item
- [ ] Not-yet item (links to a TODO below)

## 4. Architecture & contract

Describe the seams: the `Module` trait / IPC commands / SDK types / DB tables.
Reference real files. Include the key data shapes.

```rust
// real snippet or contract, trimmed
```

## 5. Todo (next)

Prioritized next steps, each with acceptance criteria.

- [ ] **N1** — thing to build; done when `<observable>`.
- [ ] **N2** — thing to build; done when `<observable>`.

## 6. Technical sheet

Single source of truth for identifiers. Mirror `docs/NAMING-CONVENTION.md`.

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Module id | `snake_case` | `module-manifests/<id>.json` |
| IPC commands | `snake_case` | `db_<verb>_<noun>` / `<domain>_<verb>` |
| Tables | `snake_case` plural, `<mod>_`-prefixed | |
| Events | `domain.event` | declared in manifest `events[]` |
| Rust types | `PascalCase` | fns `snake_case` |
| TS files | `PascalCase.tsx` | hooks `useX` |

## 7. References

- `docs/PLAN.md` (phase row)
- `docs/NAMING-CONVENTION.md` (identifiers)
- source: `src-tauri/src/...`, `src/...`
