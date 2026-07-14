import { Link } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import {
  Palette,
  Sparkles,
  SlidersHorizontal,
  Eye,
  ArrowRight,
  Sun,
  Moon,
  LayoutGrid,
} from "lucide-react";
import {
  PageTransition,
  StaggerGroup,
  StaggerItem,
} from "@/components/ui/PageTransition";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Glass } from "@/components/ui/Glass";
import {
  useTheme,
  ACCENTS,
  type AccentName,
  type SurfaceStyle,
  type UiDensity,
  type ThemeMode,
} from "@/components/theme/ThemeProvider";

/* hex per accent — mirror of globals.css / ThemeSwitcher (smeMaster parity) */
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

const DENSITIES: UiDensity[] = ["compact", "normal", "relaxed"];

interface ThemePreset {
  id: string;
  name: string;
  description: string;
  mode: ThemeMode;
  accentHex: string;
  surface: SurfaceStyle;
  density: UiDensity;
  radius: number;
  glassIntensity?: number;
}

/**
 * Curated studio presets. Each is a *combination* of the real ThemeProvider
 * tokens — clicking one fans out to the genuine `useTheme` setters, which
 * write the CSS vars globally so every open page re-themes instantly.
 */
const PRESETS: ThemePreset[] = [
  {
    id: "midnight",
    name: "Midnight",
    description: "Deep indigo on near-black, relaxed spacing.",
    mode: "dark",
    accentHex: "#6366f1",
    surface: "flat",
    density: "relaxed",
    radius: 16,
  },
  {
    id: "aurora",
    name: "Aurora",
    description: "Emerald glow over a frosted glass surface.",
    mode: "dark",
    accentHex: "#34d399",
    surface: "glass",
    density: "normal",
    radius: 18,
  },
  {
    id: "solar",
    name: "Solar",
    description: "Warm amber on daylight, compact and crisp.",
    mode: "light",
    accentHex: "#f59e0b",
    surface: "flat",
    density: "normal",
    radius: 12,
  },
  {
    id: "mono",
    name: "Mono",
    description: "Slate monochrome, tight compact density.",
    mode: "dark",
    accentHex: "#94a3b8",
    surface: "flat",
    density: "compact",
    radius: 10,
  },
  {
    id: "glass",
    name: "Glass",
    description: "Sky-tinted frosted surface, generous radius.",
    mode: "dark",
    accentHex: "#38bdf8",
    surface: "glass",
    density: "normal",
    radius: 20,
  },
  {
    id: "liquid",
    name: "Liquid",
    description: "Full-strength liquid glass, violet depth, huge radius.",
    mode: "dark",
    accentHex: "#a78bfa",
    surface: "glass",
    density: "normal",
    radius: 22,
    glassIntensity: 1,
  },
  {
    id: "aurora-glass",
    name: "Aurora Glass",
    description: "Frosted glass with emerald glow, refined refraction.",
    mode: "dark",
    accentHex: "#34d399",
    surface: "glass",
    density: "normal",
    radius: 18,
    glassIntensity: 0.7,
  },
];

/** Representative surface tokens for a mode — used only for the static mini mocks. */
function mockTokens(mode: ThemeMode) {
  if (mode === "light") {
    return {
      surface: "#f7f7f8",
      border: "#e3e3e8",
      text: "#18181b",
      muted: "#6b7280",
    };
  }
  return {
    surface: "#1c1c20",
    border: "#2a2a30",
    text: "#f4f4f5",
    muted: "#a1a1aa",
  };
}

function MiniMock({
  accent,
  mode,
  radius,
}: {
  accent: string;
  mode: ThemeMode;
  radius: number;
}) {
  const t = mockTokens(mode);
  return (
    <div
      style={{
        background: t.surface,
        borderColor: t.border,
        color: t.text,
        borderRadius: radius,
      }}
      className="border p-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold" style={{ color: t.text }}>
          Panel
        </span>
        <span
          style={{ background: accent }}
          className="h-2.5 w-2.5 rounded-full"
        />
      </div>
      <p className="mt-1 text-[10px]" style={{ color: t.muted }}>
        Subtle muted caption text.
      </p>
      <div
        style={{ background: accent, borderRadius: Math.max(radius - 6, 4) }}
        className="mt-2 px-2 py-1 text-center text-[10px] font-medium text-white"
      >
        Action
      </div>
    </div>
  );
}

export function Theming() {
  const reduce = useReducedMotion();
  const {
    mode,
    accent,
    customAccent,
    surface,
    density,
    radius,
    glassIntensity,
    setMode,
    setAccent,
    setCustomAccent,
    setSurface,
    setDensity,
    setRadius,
    setGlassIntensity,
  } = useTheme();

  const applyPreset = (p: ThemePreset) => {
    setMode(p.mode);
    setCustomAccent(p.accentHex);
    setSurface(p.surface);
    setDensity(p.density);
    setRadius(p.radius);
    if (p.glassIntensity !== undefined) setGlassIntensity(p.glassIntensity);
  };

  const activePresetId = PRESETS.find(
    (p) =>
      customAccent === p.accentHex &&
      mode === p.mode &&
      surface === p.surface &&
      density === p.density &&
      radius === p.radius &&
      (p.glassIntensity === undefined || glassIntensity === p.glassIntensity)
  )?.id;

  const accentValue = customAccent ?? ACCENT_HEX[accent];
  const currentAccentLabel = customAccent ?? accent;

  return (
    <PageTransition>
      <PageHeader
        title="Theming"
        description="The token layer every page inherits. Edit the global CSS variables here and the whole app — Crud Builder, Config, Modules — re-themes in real time. Changes persist across reloads."
        icon={<Palette className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            Live ·{" "}
            <span className="font-medium text-[var(--text)]">
              {currentAccentLabel}
            </span>{" "}
            accent · <span className="font-medium text-[var(--text)]">{mode}</span>{" "}
            · {surface}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <Link
              to="/modules"
              className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]"
            >
              <LayoutGrid className="h-4 w-4" />
              See it on modules
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/config"
              className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--accent-soft)] px-3 py-1.5 text-sm font-medium text-[var(--text)] transition-colors hover:opacity-90"
            >
              Configure app
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* ── Preset gallery ─────────────────────────────────────────── */}
        <Card
          title="Preset gallery"
          subtitle="One click applies a full token combination globally."
          actions={<Sparkles className="h-4 w-4 text-[var(--accent)]" />}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StaggerGroup>
            {PRESETS.map((p) => {
              const isActive = activePresetId === p.id;
              return (
                <StaggerItem
                  key={p.id}
                  whileHover={reduce ? undefined : { scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                >
                  <button
                    onClick={() => applyPreset(p)}
                    aria-pressed={isActive}
                    className={`group block w-full rounded-xl border p-3 text-left transition-all ${
                      isActive
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent-soft)]"
                    }`}
                  >
                    <MiniMock
                      accent={p.accentHex}
                      mode={p.mode}
                      radius={p.radius}
                    />
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text)]">
                        {p.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                          isActive
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--bg)] text-[var(--text-muted)]"
                        }`}
                      >
                        {isActive ? "active" : "apply"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {p.description}
                    </p>
                  </button>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
          </div>
        </Card>

        {/* ── Token editor ──────────────────────────────────────────── */}
        <Card
          title="Token editor"
          subtitle="Fine-tune the core tokens. Every control writes the live CSS variable."
          actions={<SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />}
        >
          <div className="space-y-5">
            {/* mode */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
                {mode === "dark" ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
                Mode
              </div>
              <div className="flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {(["dark", "light"] as ThemeMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      mode === m
                        ? "bg-[var(--accent)] text-white"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* accent — custom hex */}
            <div className="flex items-center justify-between gap-3">
              <label className="text-sm font-medium text-[var(--text)]">
                Accent color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={accentValue}
                  onChange={(e) => setCustomAccent(e.target.value)}
                  aria-label="Custom accent color"
                  className="h-8 w-8 cursor-pointer rounded-md border border-[var(--border)] bg-transparent"
                />
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {accentValue}
                </span>
              </div>
            </div>

            {/* accent — named chips */}
            <div>
              <p className="mb-2 text-xs text-[var(--text-muted)]">
                Or pick a named accent
              </p>
              <div className="flex flex-wrap gap-2">
                {ACCENTS.map((a: AccentName) => (
                  <button
                    key={a}
                    onClick={() => setAccent(a)}
                    aria-label={a}
                    title={a}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      accent === a && !customAccent
                        ? "scale-110 border-white"
                        : "border-transparent hover:scale-105"
                    }`}
                    style={{ background: ACCENT_HEX[a] }}
                  />
                ))}
              </div>
            </div>

            {/* surface */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text)]">
                Surface
              </span>
              <div className="flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {(["flat", "glass"] as SurfaceStyle[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSurface(s)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      surface === s
                        ? "bg-[var(--accent)] text-white"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* glass intensity */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--text)]">
                  Glass intensity
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {Math.round(glassIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={glassIntensity}
                onChange={(e) => setGlassIntensity(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
                aria-label="Glass intensity"
                disabled={surface !== "glass"}
              />
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {surface === "glass"
                  ? "Dials blur, saturation, and refraction depth."
                  : "Enable the Glass surface above to use."}
              </p>
            </div>

            {/* density */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text)]">
                Density
              </span>
              <select
                value={density}
                onChange={(e) => setDensity(e.target.value as UiDensity)}
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm capitalize text-[var(--text)]"
              >
                {DENSITIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* radius */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--text)]">
                  Corner radius
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {radius}px
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={24}
                step={1}
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
                aria-label="Corner radius"
              />
            </div>
          </div>
        </Card>

        {/* ── Live preview ───────────────────────────────────────────── */}
        <Card
          className="lg:col-span-2"
          title="Live preview"
          subtitle="A mocked component using the real var(--*) tokens — proof that the whole app depends on this studio."
          actions={<Eye className="h-4 w-4 text-[var(--accent)]" />}
        >
          <div
            style={{ borderRadius: "var(--radius)" }}
            className="border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <div className="flex items-center gap-3">
              <span
                style={{ borderRadius: "var(--radius)" }}
                className="flex h-9 w-9 items-center justify-center bg-[var(--accent)] text-sm font-bold text-white"
              >
                A
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text)]">
                  Live component
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Re-themes the instant you change a token above.
                </p>
              </div>
              <span className="ml-auto rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                {currentAccentLabel} · {mode}
              </span>
            </div>

            <p className="mt-3 text-sm text-[var(--text)]">
              Primary content renders with{" "}
              <code className="rounded bg-[var(--bg)] px-1 text-[var(--accent)]">
                var(--text)
              </code>{" "}
              and muted notes with{" "}
              <code className="rounded bg-[var(--bg)] px-1 text-[var(--accent)]">
                var(--text-muted)
              </code>
              .
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                style={{ borderRadius: "var(--radius)" }}
                className="bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                Primary action
              </button>
              <button
                style={{ borderRadius: "var(--radius)" }}
                className="border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)]"
              >
                Secondary
              </button>
              <input
                placeholder="Themed input"
                style={{ borderRadius: "var(--radius)" }}
                className="flex-1 border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            {surface === "glass" ? (
              <div className="mt-4">
                <p className="mb-2 text-xs text-[var(--text-muted)]">
                  Live liquid-glass surface (intensity {Math.round(glassIntensity * 100)}%):
                </p>
                <Glass
                  noise
                  className="relative flex items-center gap-3 p-4"
                  style={{ borderRadius: "var(--radius)" }}
                >
                  <span
                    style={{ borderRadius: "var(--radius)" }}
                    className="flex h-9 w-9 items-center justify-center bg-[var(--accent)] text-sm font-bold text-white"
                  >
                    G
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      Glass primitive
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Blur, saturation and sheen scale with the slider above.
                    </p>
                  </div>
                </Glass>
              </div>
            ) : null}

            <div
              style={{ borderRadius: "var(--radius)" }}
              className="mt-3 overflow-hidden border border-[var(--border)]"
            >
              <div className="flex border-b border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)]">
                <span className="flex-1">Module</span>
                <span>Status</span>
              </div>
              {[
                ["crm", "active"],
                ["billing", "draft"],
                ["signage", "live"],
              ].map(([name, status]) => (
                <div
                  key={name}
                  className="flex items-center border-b border-[var(--border)] px-3 py-1.5 text-sm last:border-b-0"
                >
                  <span className="flex-1 text-[var(--text)]">{name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      status === "live"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : status === "active"
                          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "bg-[var(--bg)] text-[var(--text-muted)]"
                    }`}
                  >
                    {status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Every open page — Crud Builder, Config, Modules — reads these same
            variables, so the studio is the single source of truth for the
            visual identity. Changes persist to{" "}
            <code className="rounded bg-[var(--bg)] px-1">localStorage</code> via{" "}
            <code className="rounded bg-[var(--bg)] px-1">useTheme</code> and
            survive a reload.
          </p>
        </Card>
      </div>
    </PageTransition>
  );
}

export default Theming;
