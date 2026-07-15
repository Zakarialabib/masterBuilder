import { useEffect, useState } from "react";
import { useConfig } from "@/hooks";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Card } from "@/components/ui/Card";
import { notify } from "@/stores/notifications";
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
 *  - Module configuration: each module's manifest `config_fields` rendered as
 *    editable inputs, persisted per-module via `config_set_module` /
 *    `config_get_module` (the N3 value-persist follow-up, shipped §57).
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

      {/* Module configuration — editable, persisted per-module */}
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
          module manifest. Values are saved per-module via{" "}
          <code className="rounded bg-[var(--bg)] px-1">config_set_module</code>{" "}
          and survive a factory reset (they live in the{" "}
          <code className="rounded bg-[var(--bg)] px-1">module_config</code>{" "}
          system table).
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
              <ModuleConfigCard key={mod.id} mod={mod} />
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

function ModuleConfigCard({ mod }: { mod: ModuleInfo }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    ipc
      .configGetModule(mod.id)
      .then((cfg) => {
        if (!cancelled) setValues(cfg ?? {});
      })
      .catch(() => {
        if (!cancelled) setValues({});
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mod.id]);

  const save = async (key: string, raw: string) => {
    setSavingKey(key);
    try {
      await ipc.configSetModule(mod.id, key, raw);
      setValues((v) => ({ ...v, [key]: raw }));
      notify.success("Saved", `${mod.name} · ${key}`);
    } catch (e) {
      notify.error("Save failed", String(e instanceof Error ? e.message : e));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--text)]">{mod.name}</span>
        <span className="font-mono text-xs text-[var(--text-muted)]">{mod.id}</span>
      </div>
      {!loaded ? (
        <div className="text-xs text-[var(--text-muted)]">Loading saved values…</div>
      ) : (
        <div className="space-y-2">
          {(mod.config_fields ?? []).map((field) => (
            <ModuleConfigFieldEditor
              key={field.key}
              field={field}
              value={values[field.key] ?? defaultToString(field.default)}
              saving={savingKey === field.key}
              onSave={(raw) => save(field.key, raw)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function defaultToString(def: unknown): string {
  if (def === undefined || def === null) return "";
  if (typeof def === "boolean") return def ? "true" : "false";
  return String(def);
}

function ModuleConfigFieldEditor({
  field,
  value,
  saving,
  onSave,
}: {
  field: ConfigField;
  value: string;
  saving: boolean;
  onSave: (raw: string) => void;
}) {
  const badge = TYPE_BADGE[field.type] ?? "bg-[var(--bg)] text-[var(--text-muted)]";
  const [draft, setDraft] = useState(value);

  // Keep local draft in sync when the saved value changes (e.g. after load).
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const inputClass =
    "mt-2 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-sm text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]";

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
        {saving && (
          <span className="text-[10px] text-[var(--text-muted)]">saving…</span>
        )}
      </div>
      <div className="mt-1 font-mono text-xs text-[var(--text-muted)]">{field.key}</div>
      {field.hint && (
        <div className="mt-0.5 text-xs text-[var(--text-muted)]">{field.hint}</div>
      )}

      {field.type === "boolean" ? (
        <label className="mt-2 flex items-center gap-2 text-sm text-[var(--text)]">
          <input
            type="checkbox"
            checked={draft === "true"}
            onChange={(e) => {
              const next = e.target.checked ? "true" : "false";
              setDraft(next);
              onSave(next);
            }}
            className="h-4 w-4"
          />
          {draft === "true" ? "enabled" : "disabled"}
        </label>
      ) : field.type === "number" ? (
        <input
          type="number"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== value && onSave(draft)}
          className={inputClass}
        />
      ) : (
        <input
          type={field.type === "secret" ? "password" : "text"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== value && onSave(draft)}
          className={inputClass}
        />
      )}
    </div>
  );
}

export default AppConfigPanel;
