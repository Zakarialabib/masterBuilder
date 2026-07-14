> ⚠️ STATUS: SUPERSEDED — Master is the product (a builder app), not a portable kernel. The convergence / "port the SDK into Simple-Signage & smeMaster" thesis was dropped 2026-07-14 (DECISIONS §51). Sibling repos are read-only reference material only. This document is retained for historical context.

# Theming

Master uses a **CSS-variable token system** so the whole app — and sibling
UIs that read the same vars — can reskin instantly without rebuilding Tailwind.

## How it works

- Tokens live in `src/styles/globals.css` as CSS custom properties (`--bg`,
  `--surface`, `--text`, `--accent`, `--radius`, …).
- `ThemeProvider` (`src/components/theme/ThemeProvider.tsx`) writes two
  attributes on `<html>` (`data-theme`, `data-accent`) and sets `--accent` /
  `--radius`. It persists the choice to `localStorage`.
- Switching `data-theme="light"` or `data-accent="blue"` swaps the token set
  via CSS attribute selectors — zero re-render of components, pure CSS.
- Components reference tokens through bracket syntax, e.g.
  `bg-[var(--surface)] border-[var(--border)] text-[var(--text)]`.

## Why not Tailwind theme config?

Tailwind v4 is CSS-first; hardcoding a theme in JS duplicates the tokens and
breaks sibling reuse. Centralizing tokens as CSS vars means smeMaster and
Simple-Signage can adopt the same vars and share a single design language.

## Public API

```ts
import { ThemeProvider, useTheme } from "@/components/theme/ThemeProvider";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";

// wrap the app once (done in src/main.tsx)
<ThemeProvider><App /></ThemeProvider>

// inside any component
const { mode, accent, setMode, setAccent, setCustomAccent, setRadius } = useTheme();
```

- `mode`: `"dark" | "light"`
- `accent`: `"violet" | "blue" | "emerald" | "rose" | "amber"` presets, or any
  hex via `setCustomAccent("#1e90ff")`.
- `radius`: corner radius in px (6–24), applied to `--radius`.
- `ThemeSwitcher` is the in-app control (header, AppShell) — mode toggle, accent
  picker, custom color, radius slider.

## Tests

`src/components/theme/ThemeProvider.test.tsx` — applies `data-*` to `<html>`,
toggles mode, switches accent, persists to localStorage.
