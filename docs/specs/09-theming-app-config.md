# Spec — `theming-app-config` (V3 + V4)

> Theming customization (V3) and the App configuration surface (V4). Two adjacent
> phases of the DX & Setup Wizard track (PLAN §4.1). Follows `docs/specs/_TEMPLATE.md`.

---

## 1. Overview

- **One-line purpose:** V3 turns the binary dark/light switch into a full `Theme`; V4
  turns the ad-hoc Settings page into a structured `AppConfig` surface that renders
  each module's declared `config_fields`.
- **Why it exists:** today appearance is one boolean (`useUi.dark`) and configuration
  is hand-coded in `Settings.tsx`. Both phases close the DX gap so the same binary can
  serve multiple suites with branded, per-suite themes and real module config — see
  PLAN §4.1 V3/V4 and the CV4 convergence goal (shared binary, `active_suite`).
- **Layer:** core (store + CSS) overlapped by the module/builder surface (Settings UI).

## 2. Scope

**In scope**
- V3: promote `useUi.dark` to a `Theme` (mode/accent/radius/density) applied via CSS
  custom properties on `:root` / `html`.
- V3: per-suite default theme; Block-Editor templates reference theme vars.
- V4: structured `AppConfig` UI (suite, locale, theme, feature flags, defaults,
  retention).
- V4: render each manifest's `config_fields` in Settings (ties to phases I/P).

**Out of scope** (locked per `PLAN.md §5`)
- Component library / Mantine — raw Tailwind keeps modules portable.
- Runtime-loaded third-party binaries as compiled modules (sidecar only, phase N).
- Setup Wizard stepper itself (V5) — V3/V4 only feed it.

## 3. Status & checklist

> Status: `next`. Copy of the phase rows from `PLAN.md` (roadmap table + §4.1).

- [x] Dark/light toggle exists (code-verified: `src/routes/Settings.tsx:16` button → `useUi.toggleDark`).
- [x] `useUi` persists a `dark` boolean + toggles `html.dark` (code-verified: `src/stores/index.ts:23`, `:37`).
- [x] Module manifests already declare `config_fields` (code-verified: `module-manifests/crm.json:32`, shape in `docs/NAMING-CONVENTION.md §6`).
- [x] CSS entry already toggles via `html:not(.dark)` (code-verified: `src/styles/globals.css:19`).
- [ ] V3 — `Theme` type + CSS vars + per-suite default (links to N1).
- [ ] V4 — render manifest `config_fields` in Settings + `AppConfig` persistence (links to N2).

## 4. Architecture & contract

Today the seam is tiny. `useUi` holds a single `dark: boolean` and `toggleDark` flips
the `dark` class on `document.documentElement` (`src/stores/index.ts:29`). `Settings.tsx`
reads `{ dark, toggleDark }` and renders one Appearance button. `globals.css` only
defines the `html:not(.dark)` override — there are no design tokens yet.

V3 target — a `Theme` replaces the boolean, applied as CSS custom properties:

```ts
// src/stores/index.ts (proposed)
type ThemeMode = "light" | "dark" | "system";
interface Theme {
  mode: ThemeMode;
  accent: string;   // hex / token, -> --accent
  radius: number;   // px, -> --radius
  density: "compact" | "comfortable"; // -> --density
}
// useUi.theme: Theme; setTheme(partial) writes CSS vars on :root
```

V4 target — modules already declare fields; Settings should render them generically:

```jsonc
// module-manifests/crm.json
"config_fields": []          // shape: { key: snake_case, type: "string"|"number"|"boolean"|"select"|"secret" }
```

`AppConfig` aggregates the suite + locale + theme + flags + per-module `config_fields`
values + defaults + retention, persisted via the existing Zustand `persist` middleware
(same pattern as `useUi` `{ name: "master-ui" }`). `useConfig` (imported in
`Settings.tsx:1`) owns feature-flag reads/writes today and becomes the config backend.

## 5. Todo (next)

- [ ] **N1** (V3) — add `Theme` type + `setTheme` to `useUi`; apply mode/accent/radius/
  density as `--accent`, `--radius`, `--density` CSS vars in `globals.css`; default by
  `active_suite`. Done when switching accent/radius updates the whole shell live.
- [ ] **N2** (V3) — make Block-Editor (`src/routes/BlockEditor.tsx`) premium templates
  reference the theme vars (no hard-coded colors). Done when a template re-themes on
  `setTheme`.
- [ ] **N3** (V4) — render each manifest's `config_fields` in `Settings.tsx` from the
  scanned registry (key snake_case → label, type → input). Done when adding a
  `config_fields` entry to `crm.json` shows a control in Settings.
- [ ] **N4** (V4) — define `AppConfig` shape (suite, locale, theme, feature_flags,
  defaults, retention), persist it, and surface suite + locale + flags controls. Done
  when AppConfig round-trips through `persist` and `useConfig`.

## 6. Technical sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| TS components | `PascalCase.tsx` | `Settings.tsx`, `BlockEditor.tsx` (`docs/NAMING-CONVENTION.md §8`) |
| Hooks | `useX` | `useUi`, `useConfig` |
| Store | Zustand `useUi` | `persist` name `master-ui` |
| Theme fields | CSS custom properties | `mode`, `accent`, `radius`, `density` → `--accent`/`--radius`/`--density` |
| Theme type | `PascalCase` | `Theme`, `ThemeMode` in `src/stores/index.ts` |
| Manifest `config_fields[].key` | `snake_case` | e.g. `imap_host` (`NAMING-CONVENTION.md §6`) |
| Manifest `config_fields[].type` | `string\|number\|boolean\|select\|secret` | drives input widget |
| AppConfig keys | `snake_case` | `suite`, `locale`, `theme`, `feature_flags`, `defaults`, `retention` |

## 7. References

- `docs/PLAN.md` (§4.1 V3/V4; roadmap rows V3, V4)
- `docs/NAMING-CONVENTION.md` (§6 manifest `config_fields`; §8 TS conventions)
- source: `src/routes/Settings.tsx`, `src/stores/index.ts`, `src/styles/globals.css`,
  `src/routes/BlockEditor.tsx`, `module-manifests/crm.json`
