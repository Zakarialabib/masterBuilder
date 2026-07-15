import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** Accent ids aligned with smeMaster COLOR_THEMES for sibling parity. */
export type AccentName =
  | "indigo"
  | "violet"
  | "rose"
  | "emerald"
  | "amber"
  | "sky"
  | "orange"
  | "slate"
  | "frost";

export type ThemeMode = "dark" | "light" | "system";
export type SurfaceStyle = "flat" | "glass";
export type UiDensity = "compact" | "normal" | "relaxed";

export interface ThemeState {
  mode: ThemeMode;
  accent: AccentName;
  /** Optional custom accent hex; overrides the preset when set. */
  customAccent?: string;
  surface: SurfaceStyle;
  density: UiDensity;
  reduceMotion: boolean;
  radius: number; // px
  /** Liquid-glass strength 0..1 (drives --glass-intensity). */
  glassIntensity: number;
}

export const ACCENTS: AccentName[] = [
  "indigo",
  "violet",
  "rose",
  "emerald",
  "amber",
  "sky",
  "orange",
  "slate",
  "frost",
];

const STORAGE_KEY = "master-theme";

const defaults: ThemeState = {
  mode: "dark",
  accent: "violet",
  surface: "flat",
  density: "normal",
  reduceMotion: false,
  radius: 14,
  glassIntensity: 0.6,
};

function load(): ThemeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return defaults;
}

interface Ctx extends ThemeState {
  setMode: (m: ThemeMode) => void;
  setAccent: (a: AccentName) => void;
  setCustomAccent: (hex: string | undefined) => void;
  setSurface: (s: SurfaceStyle) => void;
  setDensity: (d: UiDensity) => void;
  setReduceMotion: (r: boolean) => void;
  setRadius: (px: number) => void;
  setGlassIntensity: (n: number) => void;
  /** Revert to default theme and clear the persisted value. */
  resetTheme: () => void;
}

/** Clamp glass intensity to 0..1. */
const clampGlass = (n: number) => Math.min(1, Math.max(0, n));

const ThemeContext = createContext<Ctx | null>(null);

/**
 * Single source of theming — shape mirrors smeMaster's ThemePreference
 * (mode, colorTheme, surface flat/glass, density, reduceMotion) so the two
 * apps share one design language. Writes data-* attributes on <html> +
 * CSS vars, persists to localStorage. Customizable: any preset accent OR an
 * arbitrary hex via `customAccent`.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ThemeState>(load);

  useEffect(() => {
    const root = document.documentElement;
    const resolvedMode =
      state.mode === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : state.mode;
    root.setAttribute("data-theme", resolvedMode);
    root.setAttribute("data-accent", state.accent);
    root.setAttribute("data-surface", state.surface);
    root.setAttribute("data-density", state.density);
    root.setAttribute("data-glass", String(clampGlass(state.glassIntensity)));
    root.classList.toggle("dark", resolvedMode === "dark");
    root.style.setProperty("--accent", state.customAccent ?? "");
    root.style.setProperty("--radius", `${state.radius}px`);
    root.style.setProperty("--glass-intensity", String(clampGlass(state.glassIntensity)));
    root.style.setProperty("--reduce-motion", state.reduceMotion ? "1" : "0");
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      setMode: (mode) => setState((s) => ({ ...s, mode })),
      setAccent: (accent) => setState((s) => ({ ...s, accent, customAccent: undefined })),
      setCustomAccent: (customAccent) => setState((s) => ({ ...s, customAccent })),
      setSurface: (surface) => setState((s) => ({ ...s, surface })),
      setDensity: (density) => setState((s) => ({ ...s, density })),
      setReduceMotion: (reduceMotion) => setState((s) => ({ ...s, reduceMotion })),
      setRadius: (radius) => setState((s) => ({ ...s, radius })),
      setGlassIntensity: (glassIntensity) =>
        setState((s) => ({ ...s, glassIntensity: clampGlass(glassIntensity) })),
      resetTheme: () => {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          /* ignore */
        }
        setState(defaults);
      },
    }),
    [state],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Ctx {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
