import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import {
  Boxes,
  CheckCircle2,
  ExternalLink,
  Flag,
  Layers,
  Loader2,
  AlertCircle,
  Settings2,
  Table2,
} from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { ConfigField, ModuleInfo } from "@/bindings/internal";
import { useConfig, useModules } from "@/hooks";
import { notify } from "@/stores/notifications";
import {
  PageTransition,
  StaggerGroup,
  StaggerItem,
} from "@/components/ui/PageTransition";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

type SaveStatus = "idle" | "saving" | "saved" | "failed";

/** Type badge accent per config-field type (mirrors AppConfigPanel). */
const TYPE_BADGE: Record<ConfigField["type"], string> = {
  string: "bg-sky-400/15 text-sky-300",
  number: "bg-emerald-400/15 text-emerald-300",
  boolean: "bg-violet-400/15 text-violet-300",
  select: "bg-amber-400/15 text-amber-300",
  secret: "bg-rose-400/15 text-rose-300",
};

/** Fields that may carry an `options` list for the select control. */
type FieldWithOptions = ConfigField & { options?: string[] };

/** Serialize a field default to the persisted string form. */
function defaultToString(field: ConfigField): string {
  if (field.default === undefined) return "";
  if (typeof field.default === "boolean") return field.default ? "true" : "false";
  return String(field.default);
}

/**
 * Reactive glass-mode flag. `.glass-surface` only renders correctly under
 * `html[data-surface="glass"]` (its `--glass-*` tokens live there); outside
 * glass mode it would flatten a card's border to transparent. Gate the class
 * on this so non-glass themes keep their solid surfaces untouched.
 */
function useIsGlass(): boolean {
  const [isGlass, setIsGlass] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-surface") === "glass",
  );
  useEffect(() => {
    const el = document.documentElement;
    const update = () => setIsGlass(el.getAttribute("data-surface") === "glass");
    update();
    const observer = new MutationObserver(update);
    observer.observe(el, {
      attributes: true,
      attributeFilter: ["data-surface"],
    });
    return () => observer.disconnect();
  }, []);
  return isGlass;
}

export function Config() {
  const navigate = useNavigate();
  const { query, setFlag } = useConfig();
  const { data: modules, isLoading } = useModules();
  const isGlass = useIsGlass();

  // Per-module table lists (for the Crud deep-link). ModuleInfo from
  // `modules_list` does not carry tables; resolve them from each manifest.
  const [tablesById, setTablesById] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (!modules?.length) return;
    let cancelled = false;
    Promise.all(
      modules.map((m) =>
        ipc
          .moduleManifest(m.id)
          .then((d) => [m.id, d.tables ?? []] as const)
          .catch(() => [m.id, []] as const)
      )
    )
      .then((entries) => {
        if (!cancelled) setTablesById(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modules]);

  const appConfig = query.data;
  const suite = appConfig?.active_suite ?? "—";
  const theme = appConfig?.theme ?? "—";
  const flags = appConfig?.feature_flags ?? {};
  const modulesWithSchema =
    modules?.filter((m) => (m.config_fields?.length ?? 0) > 0) ?? [];

  return (
    <PageTransition>
      <PageHeader
        title="Configuration"
        description="App-level settings and every installed module's configuration in one place. Edit values and they persist on the host."
        icon={<Settings2 className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            {modules?.length ?? 0} module(s) · {modulesWithSchema.length} with
            config schema
          </span>
        }
      />

      {/* ---- App-level config ---- */}
      <Card padding="md" className={`mb-5${isGlass ? " glass-surface" : ""}`}>
        <div className="mb-3 flex items-center gap-2">
          <Flag className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-[var(--text)]">
            App configuration
          </h2>
        </div>
        <p className="mb-3 text-sm text-[var(--text-muted)]">
          Active suite and theme are controlled by the backend; feature flags
          toggle optional tooling and apply immediately.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
            <div className="text-xs text-[var(--text-muted)]">Active suite</div>
            <div className="mt-0.5 font-medium text-[var(--text)]">{suite}</div>
          </div>
          <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
            <div className="text-xs text-[var(--text-muted)]">Theme</div>
            <div className="mt-0.5 font-medium capitalize text-[var(--text)]">
              {theme}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-2 text-xs uppercase tracking-wide text-[var(--text-muted)]">
            Feature flags
          </div>
          {Object.keys(flags).length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--border)] bg-[var(--bg)] p-3 text-center text-sm text-[var(--text-muted)]">
              No feature flags configured.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {Object.entries(flags).map(([k, v]) => (
                <label
                  key={k}
                  className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={v}
                    onChange={(e) =>
                      setFlag.mutate({ key: k, value: e.target.checked })
                    }
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span className="truncate text-[var(--text)]">{k}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* ---- Per-module config ---- */}
      <div className="mb-3 flex items-center gap-2">
        <Layers className="h-4 w-4 text-violet-400" />
        <h2 className="text-sm font-semibold text-[var(--text)]">
          Module configuration
        </h2>
      </div>

      {isLoading ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-6 text-center text-sm text-[var(--text-muted)]">
          Loading modules…
        </div>
      ) : !modules || modules.length === 0 ? (
        <Card padding="md" className={isGlass ? " glass-surface" : ""}>
          <EmptyState
            icon={<Boxes className="h-8 w-8" />}
            title="No modules installed"
            description="Install a module from the Catalog or Modules page to configure it here."
            action={
              <button
                onClick={() => navigate("/modules")}
                className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Go to Modules
              </button>
            }
          />
        </Card>
      ) : (
        <StaggerGroup>
          {modules.map((mod) => (
            <StaggerItem key={mod.id} className="mb-4">
              <ModuleConfigCard
                module={mod}
                tables={tablesById[mod.id] ?? []}
              />
            </StaggerItem>
          ))}
        </StaggerGroup>
      )}
    </PageTransition>
  );
}

function ModuleConfigCard({
  module,
  tables,
}: {
  module: ModuleInfo;
  tables: string[];
}) {
  const reduce = useReducedMotion();
  const isGlass = useIsGlass();
  const fields = module.config_fields ?? [];

  // Loaded persisted values (string bag) + per-field save status.
  const [values, setValues] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, SaveStatus>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ipc
      .configGetModule(module.id)
      .then((stored) => {
        if (cancelled) return;
        const initial: Record<string, string> = {};
        for (const f of fields) initial[f.key] = stored?.[f.key] ?? defaultToString(f);
        setValues(initial);
      })
      .catch(() => {
        if (cancelled) return;
        const initial: Record<string, string> = {};
        for (const f of fields) initial[f.key] = defaultToString(f);
        setValues(initial);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // fields is derived from module prop and is stable for a given module.id
  }, [module.id]);

  const persist = async (field: ConfigField, raw: string) => {
    setStatus((s) => ({ ...s, [field.key]: "saving" }));
    try {
      await ipc.configSetModule(module.id, field.key, raw);
      setStatus((s) => ({ ...s, [field.key]: "saved" }));
      notify.success(`Saved ${field.label}`, module.name);
      window.setTimeout(() => {
        setStatus((s) =>
          s[field.key] === "saved" ? { ...s, [field.key]: "idle" } : s
        );
      }, 1600);
    } catch (e) {
      setStatus((s) => ({ ...s, [field.key]: "failed" }));
      notify.error(`Failed to save ${field.label}`, String(e));
    }
  };

  const crudTable = tables[0];

  return (
    <Card
      padding="md"
      title={module.name}
      subtitle={`${module.id} · v${module.version}`}
      className={isGlass ? " glass-surface" : ""}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {crudTable && (
            <Link
              to={`/crud?table=${encodeURIComponent(crudTable)}`}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
              title={`Open ${crudTable} in Crud Builder`}
            >
              <Table2 className="h-3.5 w-3.5" /> Data
            </Link>
          )}
          <Link
            to={`/modules/${module.id}`}
            className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Open module <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {fields.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">
          This module declares no configurable options.
        </p>
      ) : !loaded ? (
        <div className="space-y-2">
          {fields.map((f) => (
            <div
              key={f.key}
              className="h-12 rounded-md border border-[var(--border)] bg-[var(--bg)]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {fields.map((field) => (
            <ConfigControl
              key={field.key}
              field={field}
              value={values[field.key] ?? ""}
              status={status[field.key] ?? "idle"}
              reduce={reduce}
              onChange={(raw) =>
                setValues((v) => ({ ...v, [field.key]: raw }))
              }
              onCommit={(raw) => persist(field, raw)}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function ConfigControl({
  field,
  value,
  status,
  reduce,
  onChange,
  onCommit,
}: {
  field: ConfigField;
  value: string;
  status: SaveStatus;
  reduce: boolean | null;
  onChange: (raw: string) => void;
  onCommit: (raw: string) => void;
}) {
  const badge = TYPE_BADGE[field.type] ?? "bg-[var(--bg)] text-[var(--text-muted)]";
  const options = (field as FieldWithOptions).options;

  const statusEl = (
    <span
      className={`flex items-center gap-1 text-[11px] ${
        status === "saving"
          ? "text-amber-300"
          : status === "saved"
            ? "text-emerald-300"
            : status === "failed"
              ? "text-rose-300"
              : "text-[var(--text-muted)]"
      }`}
    >
      {status === "saving" && <Loader2 className="h-3 w-3 animate-spin" />}
      {status === "saved" && <CheckCircle2 className="h-3 w-3" />}
      {status === "failed" && <AlertCircle className="h-3 w-3" />}
      {status === "saving"
        ? "Saving…"
        : status === "saved"
          ? "Saved"
          : status === "failed"
            ? "Failed"
            : ""}
    </span>
  );

  const control = (() => {
    switch (field.type) {
      case "boolean": {
        const on = value === "true";
        return (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => {
              const next = on ? "false" : "true";
              onChange(next);
              onCommit(next);
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              on ? "bg-[var(--accent)]" : "bg-white/15"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                on ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        );
      }
      case "number":
        return (
          <input
            type="number"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => onCommit(e.target.value)}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
          />
        );
      case "secret":
        return (
          <input
            type="password"
            value={value}
            placeholder="••••••••"
            onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => onCommit(e.target.value)}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-sm text-[var(--text)]"
          />
        );
      case "select":
        if (options && options.length > 0) {
          return (
            <select
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                onCommit(e.target.value);
              }}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
            >
              {options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          );
        }
        return (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => onCommit(e.target.value)}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
          />
        );
      default:
        return (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => onCommit(e.target.value)}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
          />
        );
    }
  })();

  return (
    <div
      className={`rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 ${
        reduce ? "" : "transition-colors"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--text)]">
          {field.label}
        </span>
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
      <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
        {field.key}
      </div>
      {field.hint && (
        <div className="mt-0.5 text-xs text-[var(--text-muted)]">
          {field.hint}
        </div>
      )}
      <div className="mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1">{control}</div>
        <div className="shrink-0">{statusEl}</div>
      </div>
    </div>
  );
}

export default Config;
