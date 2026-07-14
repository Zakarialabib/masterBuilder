import { useConfig } from "@/hooks";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Card } from "@/components/ui/Card";
import { Flag, Boxes, Sparkles } from "lucide-react";

/**
 * Structured App configuration surface (V4).
 *
 * Renders:
 *  - Active suite: read-only (no suite setter exists in the IPC contract).
 *  - Feature flags: interactive toggles via useConfig().setFlag.
 *  - Theme preset: read-only summary of the live theme (accent/surface/density).
 *
 * BLOCKER (out of leaf scope, single-owner backend+binding change required):
 *   rendering each module manifest's `config_fields` here is not possible —
 *   ModuleInfo in bindings/internal.ts does NOT include `config_fields`, so the
 *   frontend cannot read it without a backend + binding change. Tracked as a
 *   TODO: surface per-module config_fields once config_get_modules (or an
 *   extended modulesList) exposes them.
 */
export function AppConfigPanel() {
  const { query, setFlag } = useConfig();
  const { accent, customAccent, surface, density } = useTheme();

  const suite = query.data?.active_suite ?? "—";
  const flags = query.data?.feature_flags ?? {};

  const accentLabel = customAccent ?? accent;

  return (
    <div className="space-y-5">
      {/* Active suite — read-only */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <Boxes className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Active suite</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* suite setter: future IPC (config_set_suite) pending — render as visual only */}
          <span
            className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-medium text-[var(--text)]"
            title="Controlled by the backend; no setter exposed yet"
          >
            {suite}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            Set at runtime by the orchestrator. A suite selector is pending a
            backend setter.
          </span>
        </div>
      </Card>

      {/* Feature flags */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <Flag className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Feature flags</h2>
          <span className="ml-auto text-xs text-[var(--text-muted)]">
            {Object.keys(flags).length} configured
          </span>
        </div>
        <p className="mb-3 text-sm text-[var(--text-muted)]">
          Tool toggles that activate optional modules (mirrors sibling{" "}
          <code className="rounded bg-[var(--bg)] px-1">FEATURE_FLAGS</code>).
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {Object.keys(flags).length === 0 && (
            <div className="col-span-full rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-4 text-center text-sm text-[var(--text-muted)]">
              No flags configured.
            </div>
          )}
          {Object.entries(flags).map(([k, v]) => (
            <label
              key={k}
              className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-2 text-sm"
            >
              <input
                type="checkbox"
                checked={v}
                onChange={(e) => setFlag.mutate({ key: k, value: e.target.checked })}
                className="h-4 w-4"
              />
              <span className="truncate text-[var(--text)]">{k}</span>
            </label>
          ))}
        </div>
      </Card>

      {/* Theme preset — read-only summary */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
        <Sparkles className="h-4 w-4 text-[var(--accent)]" />
        <span>
          Theme preset:{" "}
          <span className="font-medium text-[var(--text)]">{accentLabel}</span> accent
          · <span className="font-medium text-[var(--text)]">{surface}</span> surface ·{" "}
          <span className="font-medium text-[var(--text)]">{density}</span> density
        </span>
      </div>
    </div>
  );
}

export default AppConfigPanel;
