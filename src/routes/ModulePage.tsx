import { useEffect, useState, type ReactNode } from "react";
import { useParams, Link } from "react-router-dom";
import {
  Boxes,
  Table2,
  Zap,
  KeyRound,
  ArrowRight,
  Database,
  Check,
  Loader2,
} from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { ModuleDetail, ConfigField } from "@/bindings/internal";
import { useModules } from "@/hooks";
import { notify } from "@/stores/notifications";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300",
  registered: "bg-neutral-500/15 text-neutral-300",
  failed: "bg-rose-500/15 text-rose-300",
  starting: "bg-amber-500/15 text-amber-300",
  stopping: "bg-amber-500/15 text-amber-300",
  stopped: "bg-neutral-500/15 text-neutral-300",
};

/// Normalize a manifest `config_fields[].type` to the canonical lowercase
/// token from NAMING-CONVENTION §6 (e.g. "NumberType" -> "number"). Unknown
/// strings fall back to lowercased verbatim so any future type still renders.
function formatType(t: string): string {
  const map: Record<string, string> = {
    NumberType: "number",
    BooleanType: "boolean",
    SelectType: "select",
    StringType: "string",
    SecretType: "secret",
  };
  return map[t] ?? t.toLowerCase();
}

function isSecretType(t: string): boolean {
  return /secret/i.test(t);
}

/// Coerce a typed config value to its persisted string form.
function toPersistString(f: ConfigField, value: string): string {
  if (f.type === "boolean") return value === "true" ? "true" : "false";
  return value;
}

/// Read an optional `options` array off a ConfigField (present for `select`
/// fields in manifests but not yet in the typed binding — read defensively).
function fieldOptions(f: ConfigField): string[] | undefined {
  return (f as unknown as { options?: string[] }).options;
}

/** Compact inline empty placeholder for a section with no items. */
function SectionEmpty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-dashed border-[var(--border)] px-3 py-4 text-sm text-[var(--text-muted)]">
      {icon}
      {text}
    </div>
  );
}

/** A single editable config control, typed per `ConfigField.type`. */
function ConfigControl({
  field,
  value,
  disabled,
  saving,
  saved,
  error,
  onChange,
  onCommit,
}: {
  field: ConfigField;
  value: string;
  disabled: boolean;
  saving: boolean;
  saved: boolean;
  error: boolean;
  onChange: (v: string) => void;
  onCommit: () => void;
}) {
  const control = (() => {
    switch (field.type) {
      case "boolean":
        return (
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={value === "true"}
              disabled={disabled}
              onChange={(e) => onChange(e.target.checked ? "true" : "false")}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-sm text-[var(--text)]">
              {value === "true" ? "Enabled" : "Disabled"}
            </span>
          </label>
        );
      case "number":
        return (
          <input
            type="number"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onCommit}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--text)] focus:border-[var(--ring)] focus:outline-none"
          />
        );
      case "select": {
        const opts = fieldOptions(field);
        if (opts && opts.length > 0) {
          return (
            <select
              value={value}
              disabled={disabled}
              onChange={(e) => {
                onChange(e.target.value);
                onCommit();
              }}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--text)] focus:border-[var(--ring)] focus:outline-none"
            >
              {opts.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          );
        }
        // No options declared -> fall through to a plain text input.
        return (
          <input
            type="text"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onCommit}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--text)] focus:border-[var(--ring)] focus:outline-none"
          />
        );
      }
      default: {
        const secret = field.type === "secret" || field.secret === true;
        return (
          <input
            type={secret ? "password" : "text"}
            value={value}
            disabled={disabled}
            placeholder={field.default !== undefined && field.default !== null ? String(field.default) : ""}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onCommit}
            autoComplete={secret ? "new-password" : "off"}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-xs text-[var(--text)] focus:border-[var(--ring)] focus:outline-none"
          />
        );
      }
    }
  })();

  return (
    <div>
      <label className="mb-1 block text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
        Value
      </label>
      {control}
      <div className="mt-1 flex h-4 items-center gap-1 text-[11px]">
        {saving && (
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <Loader2 className="h-3 w-3 animate-spin" /> Saving…
          </span>
        )}
        {saved && !saving && (
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <Check className="h-3 w-3" /> Saved
          </span>
        )}
        {error && !saving && (
          <span className="text-rose-300">Save failed</span>
        )}
      </div>
    </div>
  );
}

/** Titled card used for each manifest facet (tables / events / config / caps). */
function Section({
  icon,
  title,
  count,
  children,
}: {
  icon: ReactNode;
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <Card padding="md">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
        {icon}
        {title}
        <span className="text-[var(--text-muted)]">({count})</span>
      </div>
      {children}
    </Card>
  );
}

export function ModulePage() {
  const { id = "" } = useParams();
  const { data: modules } = useModules();
  const [detail, setDetail] = useState<ModuleDetail | null>(null);

  // Per-field live edit values (strings) + dirty/saving/error state.
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setDetail(null);
    ipc
      .moduleManifest(id)
      .then((r) => {
        if (alive) setDetail(r);
      })
      .catch(() => {
        if (alive) notify.error("Module not found", `No manifest for "${id}".`);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  // Load persisted config values once the manifest (and thus the field list)
  // is known. Falls back to the manifest default for unset keys.
  useEffect(() => {
    let alive = true;
    const fields = detail?.config_fields ?? [];
    if (fields.length === 0) {
      setLoaded(true);
      return;
    }
    ipc
      .configGetModule(id)
      .then((stored) => {
        if (!alive) return;
        const next: Record<string, string> = {};
        for (const f of fields) {
          const v = stored[f.key];
          if (v !== undefined && v !== null) {
            next[f.key] = v;
          } else if (f.default !== undefined && f.default !== null) {
            next[f.key] = String(f.default);
          } else {
            next[f.key] = f.type === "boolean" ? "false" : "";
          }
        }
        setValues(next);
        setLoaded(true);
      })
      .catch(() => {
        if (!alive) return;
        // On failure, seed from manifest defaults so the controls still work.
        const next: Record<string, string> = {};
        for (const f of fields) {
          next[f.key] =
            f.default !== undefined && f.default !== null
              ? String(f.default)
              : f.type === "boolean"
                ? "false"
                : "";
        }
        setValues(next);
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [id, detail]);

  const setValue = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSavedKey(null);
    setErrorKey(null);
  };

  const persist = async (f: ConfigField) => {
    const value = toPersistString(f, values[f.key] ?? "");
    setSavingKey(f.key);
    setErrorKey(null);
    try {
      await ipc.configSetModule(id, f.key, value);
      if (f.type === "boolean") {
        // no-op; value already reflected in state
      }
      setSavedKey(f.key);
      notify.success("Config saved", `${f.key} updated.`);
    } catch (e) {
      setErrorKey(f.key);
      notify.error(
        "Failed to save config",
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      setSavingKey(null);
    }
  };

  const status =
    modules?.find((m) => m.id === id)?.status ?? detail?.status ?? "registered";

  const tables = detail?.tables ?? [];
  const events = detail?.events ?? [];
  const capabilities = detail?.capabilities ?? [];
  const config = detail?.config_fields ?? [];

  const hasTables = tables.length > 0;

  const meta = detail ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--text-muted)]">
      <span
        className={`rounded-md px-2 py-1 text-xs font-medium capitalize ${
          STATUS_STYLE[status] ?? STATUS_STYLE.registered
        }`}
      >
        {status}
      </span>
      <span className="inline-flex items-center gap-1">
        <Table2 className="h-3.5 w-3.5" />
        {tables.length} table{tables.length === 1 ? "" : "s"}
      </span>
      <span className="inline-flex items-center gap-1">
        <Zap className="h-3.5 w-3.5" />
        {events.length} event{events.length === 1 ? "" : "s"}
      </span>
      <span className="inline-flex items-center gap-1">
        <KeyRound className="h-3.5 w-3.5" />
        {config.length} config {config.length === 1 ? "field" : "fields"}
      </span>
    </div>
  ) : (
    <span
      className={`rounded-md px-2 py-1 text-xs font-medium capitalize ${
        STATUS_STYLE[status] ?? STATUS_STYLE.registered
      }`}
    >
      {status}
    </span>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={detail?.name ?? id}
        description={
          detail?.description ??
          "Module detail — tables, events, capabilities and configuration."
        }
        icon={<Boxes className="h-4 w-4" />}
        meta={meta}
        actions={
          hasTables ? (
            <Link
              to={`/crud?table=${tables[0]}`}
              className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              <Database className="h-4 w-4" /> Open in Crud Builder
            </Link>
          ) : undefined
        }
      />

      {!detail ? (
        <Card padding="md">
          <EmptyState
            icon={<Boxes className="h-8 w-8" />}
            title="Loading module…"
            description="Reading the manifest from the registry."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Tables — primary CTA surface: each row deep-links to Crud Builder */}
          <Section
            icon={<Table2 className="h-4 w-4" />}
            title="Tables"
            count={tables.length}
          >
            {!hasTables ? (
              <SectionEmpty
                icon={<Table2 className="h-4 w-4" />}
                text="This module declares no tables."
              />
            ) : (
              <div className="space-y-1.5">
                {tables.map((t) => (
                  <Link
                    key={t}
                    to={`/crud?table=${t}`}
                    className="group flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left transition-colors hover:border-[var(--ring)] hover:bg-[var(--surface-2)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Table2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate font-mono text-sm text-[var(--text)]">
                        {t}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--accent)]">
                      Open in Crud Builder
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Section>

          <div className="space-y-4">
            <Section
              icon={<Zap className="h-4 w-4" />}
              title="Capabilities"
              count={capabilities.length}
            >
              {capabilities.length === 0 ? (
                <SectionEmpty
                  icon={<Zap className="h-4 w-4" />}
                  text="No capabilities declared."
                />
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {capabilities.map((c) => (
                    <span
                      key={c}
                      className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 font-mono text-xs text-[var(--text-muted)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </Section>

            <Section
              icon={<Zap className="h-4 w-4" />}
              title="Events"
              count={events.length}
            >
              {events.length === 0 ? (
                <SectionEmpty
                  icon={<Zap className="h-4 w-4" />}
                  text="No events declared."
                />
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {events.map((e) => (
                    <span
                      key={e}
                      className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 font-mono text-xs text-[var(--text-muted)]"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              )}
            </Section>

            {/* Configuration — editable + persisted per-module values.
                Loaded via configGetModule; saved via configSetModule on
                blur/change. Falls back to the manifest default. */}
            <Section
              icon={<KeyRound className="h-4 w-4" />}
              title="Configuration"
              count={config.length}
            >
              {config.length === 0 ? (
                <SectionEmpty
                  icon={<KeyRound className="h-4 w-4" />}
                  text="No config fields."
                />
              ) : (
                <dl className="divide-y divide-[var(--border)] overflow-hidden rounded-md border border-[var(--border)]">
                  {config.map((f) => (
                    <div
                      key={f.key}
                      className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <dt className="font-mono text-sm text-[var(--text)]">
                            {f.key}
                          </dt>
                          <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                            {formatType(f.type)}
                          </span>
                          {f.required && (
                            <span className="text-[10px] font-medium text-amber-300">
                              required
                            </span>
                          )}
                          {isSecretType(f.type) && (
                            <span className="text-[10px] font-medium text-rose-300">
                              secret
                            </span>
                          )}
                        </div>
                        {f.label && (
                          <dd className="mt-0.5 text-sm text-[var(--text)]">
                            {f.label}
                          </dd>
                        )}
                        {f.hint && (
                          <dd className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {f.hint}
                          </dd>
                        )}
                        {f.default !== undefined && f.default !== null && (
                          <dd className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                            <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono">
                              {isSecretType(f.type)
                                ? "••••"
                                : String(f.default)}
                            </span>
                            <span className="opacity-70">default</span>
                          </dd>
                        )}
                      </div>
                      <div className="sm:w-56 sm:shrink-0">
                        <ConfigControl
                          field={f}
                          value={values[f.key] ?? ""}
                          disabled={!loaded}
                          saving={savingKey === f.key}
                          saved={savedKey === f.key}
                          error={errorKey === f.key}
                          onChange={(v) => setValue(f.key, v)}
                          onCommit={() => persist(f)}
                        />
                      </div>
                    </div>
                  ))}
                </dl>
              )}
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}

export default ModulePage;
