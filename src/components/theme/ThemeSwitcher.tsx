import { Sun, Moon, Palette } from "lucide-react";
import { useTheme, ACCENTS, type AccentName } from "./ThemeProvider";

/**
 * In-app customization panel: mode toggle, accent picker (presets + custom
 * hex), and a radius slider. Writes straight to the ThemeProvider, which
 * persists + applies the CSS vars for the whole app.
 */
export function ThemeSwitcher() {
  const { mode, accent, customAccent, radius, setMode, setAccent, setCustomAccent, setRadius } =
    useTheme();

  return (
    <div className="flex items-center gap-3 text-sm">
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
            style={{ background: `var(--accent-${a})`, backgroundColor: accentBg(a) }}
          />
        ))}
        <input
          type="color"
          value={customAccent ?? accentBg(accent)}
          onChange={(e) => setCustomAccent(e.target.value)}
          className="h-5 w-5 cursor-pointer rounded border border-[var(--border)] bg-transparent"
          title="Custom accent"
        />
      </div>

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

// map accent name -> its CSS var hex (mirror of globals.css)
function accentBg(a: AccentName): string {
  return {
    violet: "#8b5cf6",
    blue: "#3b82f6",
    emerald: "#10b981",
    rose: "#f43f5e",
    amber: "#f59e0b",
  }[a];
}
