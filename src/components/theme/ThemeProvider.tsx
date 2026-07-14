import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type ThemeMode = "dark" | "light";
export type AccentName = "violet" | "blue" | "emerald" | "rose" | "amber";

export interface ThemeState {
  mode: ThemeMode;
  accent: AccentName;
  /** Optional custom accent hex; overrides the preset when set. */
  customAccent?: string;
  radius: number; // px
}

export const ACCENTS: AccentName[] = ["violet", "blue", "emerald", "rose", "amber"];

const STORAGE_KEY = "master-theme";

const defaults: ThemeState = { mode: "dark", accent: "violet", radius: 14 };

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
  setRadius: (px: number) => void;
}

const ThemeContext = createContext<Ctx | null>(null);

/**
 * Single source of theming. Writes `data-theme` / `data-accent` on <html> and
 * sets the CSS vars (--accent / --radius) so the whole app + sibling UIs that
 * read these vars stay in sync. Persists to localStorage. Customizable: any
 * preset accent OR an arbitrary hex via `customAccent`.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ThemeState>(load);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", state.mode);
    root.setAttribute("data-accent", state.accent);
    root.classList.toggle("dark", state.mode === "dark");
    root.style.setProperty("--accent", state.customAccent ?? "");
    root.style.setProperty("--radius", `${state.radius}px`);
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
      setRadius: (radius) => setState((s) => ({ ...s, radius })),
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
