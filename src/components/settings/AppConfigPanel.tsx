import { useEffect, useState } from "react";
import { useConfig } from "@/hooks";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Card } from "@/components/ui/Card";
import { Flag, Boxes, Sparkles, Layers } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { ModuleInfo, ConfigField } from "@/bindings/internal";

/**
 * Structured App configuration surface (V4-N3).
 *
 * Renders:
 *  - Active suite: read-only (no suite setter exists in the IPC contract).
 *  - Feature flags: interactive toggles via useConfig().setFlag.
 *  - Theme preset: read-only summary of the live theme (accent/surface/density).
 *  - Module configuration: read-only manifest `config_fields` schema per
 *    module, fetched from `ipc.modulesList()`. Values are NOT persisted — there
 *    is no per-module config-value store or setter IPC yet (DECISIONS §37/§38).
 *    The schema is shown purely as documentation/discovery for now.
 */
export function AppConfigPanel() {
  const { query, setFlag } = useConfig();
  const { accent, customAccent, surface, density } = useTheme();

  const suite = query.data?.active_suite ?? "—";
  const flags = query.data?.feature_flags ?? {};

  const accentLabel = customAccent ?? accent;

  // Module catalog — fetched read-only; no per-module config setter exists yet.
  const [modules, setModules] = useState<ModuleInfo[]>([]);
  const [modulesLoading, setModulesLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    setModulesLoading(true);
    ipc
      .modulesList()
      .then((list) => {
        if (!cancelled) setModules(list ?? []);
      })
      .catch(() => {
        if (!cancelled) setModules([]);
      })
      .finally(() => {
        if (!cancelled) setModulesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const modulesWithSchema = modules.filter(
    (m) => (m.config_fields?.length ?? 0) > 0
  );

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

      {/* Module configuration — read-only manifest schema */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <Layers className="h-4 w-4 text-violet-400" />
          <h2 className="text-sm font-semibold text-[var(--text)]">
            Module configuration
          </h2>
          <span className="ml-auto text-xs text-[var(--text-muted)]">
            {modulesWithSchema.length} module(s) with schema
          </span>
        </div>
        <p className="mb-3 text-sm text-[var(--text-muted)]">
          Declared{" "}
          <code className="rounded bg-[var(--bg)] px-1">config_fields</code> per
          module manifest. Read-only schema — saving per-module config values
          arrives next.
        </p>

        {modulesLoading ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-4 text-center text-sm text-[var(--text-muted)]">
            Loading module catalog…
          </div>
        ) : modulesWithSchema.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-4 text-center text-sm text-[var(--text-muted)]">
            No module config schemas declared.
          </div>
        ) : (
          <div className="space-y-4">
            {modulesWithSchema.map((mod) => (
              <div
                key={mod.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[var(--text)]">
                    {mod.name}
                  </span>
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    {mod.id}
                  </span>
                </div>
                <div className="space-y-2">
                  {(mod.config_fields ?? []).map((field) => (
                    <ModuleConfigFieldRow key={field.key} field={field} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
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

/** Accent tokens per config-field type badge. */
const TYPE_BADGE: Record<ConfigField["type"], string> = {
  string: "bg-sky-400/15 text-sky-300",
  number: "bg-emerald-400/15 text-emerald-300",
  boolean: "bg-violet-400/15 text-violet-300",
  select: "bg-amber-400/15 text-amber-300",
  secret: "bg-rose-400/15 text-rose-300",
};

function ModuleConfigFieldRow({ field }: { field: ConfigField }) {
  const badge = TYPE_BADGE[field.type] ?? "bg-[var(--bg)] text-[var(--text-muted)]";
  const displayDefault =
    field.type === "secret"
      ? "••••••••"
      : field.default === undefined
        ? ""
        : String(field.default);

  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--text)]">{field.label}</span>
        {field.required && (
          <span className="text-[10px] font-medium uppercase tracking-wide text-rose-400">
            required
          </span>
        )}
        {field.secret && (
          <span className="text-[10px] font-medium uppercase tracking-wide text-rose-300">
            secret
          </span>
        )}
        <span
          className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium ${badge}`}
        >
          {field.type}
        </span>
      </div>
      <div className="mt-1 font-mono text-xs text-[var(--text-muted)]">{field.key}</div>
      {field.hint && (
        <div className="mt-0.5 text-xs text-[var(--text-muted)]">{field.hint}</div>
      )}
      <input
        type={field.type === "secret" ? "password" : "text"}
        disabled
        value={displayDefault}
        placeholder="schema only — saving per-module config arrives next"
        aria-label={`${field.label} (read-only schema)`}
        className="mt-2 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text-muted)] opacity-70"
      />
    </div>
  );
}

export default AppConfigPanel;
