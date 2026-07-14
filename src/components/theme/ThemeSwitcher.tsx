import { Sun, Moon, Palette, Layers, Rows3, Sparkles } from "lucide-react";
import { useTheme, ACCENTS, type AccentName } from "./ThemeProvider";

// hex per accent (mirror of globals.css / smeMaster COLOR_THEMES dark)
const ACCENT_HEX: Record<AccentName, string> = {
  indigo: "#818cf8",
  violet: "#a78bfa",
  rose: "#fb7185",
  emerald: "#34d399",
  amber: "#fbbf24",
  sky: "#38bdf8",
  orange: "#fb923c",
  slate: "#94a3b8",
  frost: "#8ab4f8",
};

const DENSITIES = ["compact", "normal", "relaxed"] as const;

/**
 * In-app customization panel: mode toggle, accent picker (smeMaster parity +
 * custom hex), surface (flat/glass), density, reduce-motion, radius. Writes
 * straight to the ThemeProvider, which persists + applies the CSS vars.
 */
export function ThemeSwitcher() {
  const {
    mode,
    accent,
    customAccent,
    surface,
    density,
    reduceMotion,
    radius,
    setMode,
    setAccent,
    setCustomAccent,
    setSurface,
    setDensity,
    setReduceMotion,
    setRadius,
  } = useTheme();

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button
        onClick={() => setMode(mode === "dark" ? "light" : "dark")}
        className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--text)] hover:bg-[var(--surface-2)]"
        title="Toggle dark/light"
      >
        {mode === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        {mode === "dark" ? "Light" : "Dark"}
      </button>

      <div className="flex items-center gap-1" title="Accent">
        <Palette className="h-4 w-4 text-[var(--text-muted)]" />
        {ACCENTS.map((a: AccentName) => (
          <button
            key={a}
            onClick={() => setAccent(a)}
            aria-label={a}
            className={`h-5 w-5 rounded-full border-2 ${
              accent === a && !customAccent ? "border-white" : "border-transparent"
            }`}
            style={{ background: ACCENT_HEX[a] }}
          />
        ))}
        <input
          type="color"
          value={customAccent ?? ACCENT_HEX[accent]}
          onChange={(e) => setCustomAccent(e.target.value)}
          className="h-5 w-5 cursor-pointer rounded border border-[var(--border)] bg-transparent"
          title="Custom accent"
        />
      </div>

      <button
        onClick={() => setSurface(surface === "glass" ? "flat" : "glass")}
        className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--text)] hover:bg-[var(--surface-2)]"
        title="Toggle glass surface"
      >
        <Layers className="h-4 w-4" />
        {surface === "glass" ? "Glass" : "Flat"}
      </button>

      <label className="flex items-center gap-1 text-[var(--text-muted)]" title="Density">
        <Rows3 className="h-4 w-4" />
        <select
          value={density}
          onChange={(e) => setDensity(e.target.value as typeof density)}
          className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 text-xs text-[var(--text)]"
        >
          {DENSITIES.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>

      <button
        onClick={() => setReduceMotion(!reduceMotion)}
        className={`flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 ${
          reduceMotion ? "bg-[var(--accent-soft)] text-[var(--text)]" : "bg-[var(--surface)] text-[var(--text-muted)]"
        }`}
        title="Reduce motion"
      >
        <Sparkles className="h-4 w-4" />
        {reduceMotion ? "Calm" : "Motion"}
      </button>

      <label className="flex items-center gap-1 text-[var(--text-muted)]" title="Corner radius">
        <span>radius</span>
        <input
          type="range"
          min={6}
          max={24}
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
          className="accent-[var(--accent)]"
        />
      </label>
    </div>
  );
}
