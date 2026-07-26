import { useEffect, useState, type ReactNode } from "react";
import { useParams, Link } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import {
  Boxes,
  Table2,
  Zap,
  KeyRound,
  ArrowRight,
  Database,
  Check,
  Loader2,
  Settings,
  Workflow,
  Layers,
  Lock,
  Copy,
  ChevronDown,
  ChevronRight,
  Library,
  Rocket,
  FileCode2,
  Save,
  RotateCcw,
  Plus,
} from "lucide-react";
import { ipc } from "@/bindings/internal";
import type {
  ModuleDetail,
  ConfigField,
  ModuleClassification,
  ModuleManifest,
  ComponentRef,
  Capability,
  AppError,
} from "@/bindings/internal";
import { useModules, useModuleHealth } from "@/hooks";
import { statusToBadge } from "@/lib/moduleHealthBadge";
import { notify } from "@/stores/notifications";
import { useSession } from "@/stores";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { PageTransition, StaggerGroup, StaggerItem } from "@/components/ui/PageTransition";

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

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300",
  registered: "bg-neutral-500/15 text-neutral-300",
  failed: "bg-rose-500/15 text-rose-300",
  starting: "bg-amber-500/15 text-amber-300",
  stopping: "bg-amber-500/15 text-amber-300",
  stopped: "bg-neutral-500/15 text-neutral-300",
};

const CLASSIFICATION_STYLE: Record<ModuleClassification, string> = {
  infrastructure: "bg-violet-500/15 text-violet-300",
  app: "bg-sky-500/15 text-sky-300",
  optional: "bg-neutral-500/15 text-neutral-300",
};

const CLASSIFICATION_LABEL: Record<ModuleClassification, string> = {
  infrastructure: "Infrastructure",
  app: "App",
  optional: "Optional",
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

/// Curated, READ-ONLY catalog of reusable component blueprints discovered in
/// the sibling repos (Simple-Signage, smeMaster). These are reference cards so
/// a module author can see proven UI patterns to compose into a manifest — the
/// source is NEVER imported or copied into `master`. Paths are relative to each
/// sibling repo root and are enumerated (not bundled) for inspiration only.
interface ComponentBlueprint {
  name: string;
  repo: "Simple-Signage" | "smeMaster";
  path: string;
  purpose: string;
}

const COMPONENT_BLUEPRINTS: ComponentBlueprint[] = [
  {
    name: "AnalyticsDashboard",
    repo: "Simple-Signage",
    path: "src/components/analytics/AnalyticsDashboard.tsx",
    purpose: "Composite metrics dashboard with chart tiles and time ranges.",
  },
  {
    name: "CameraGrid",
    repo: "Simple-Signage",
    path: "src/components/cctv/CameraGrid.tsx",
    purpose: "Responsive tiled media grid with live previews and status overlays.",
  },
  {
    name: "ChannelPlayer",
    repo: "Simple-Signage",
    path: "src/components/channels/ChannelPlayer.tsx",
    purpose: "Playlist/loop playback surface with scheduling hooks.",
  },
  {
    name: "SettingsCard",
    repo: "Simple-Signage",
    path: "src/components/common/SettingsCard.tsx",
    purpose: "Grouped settings row with title, description and inline control.",
  },
  {
    name: "DataList",
    repo: "Simple-Signage",
    path: "src/components/common/DataList.tsx",
    purpose: "Virtualized list/table primitive with selection and actions.",
  },
  {
    name: "ResizablePanel",
    repo: "Simple-Signage",
    path: "src/components/common/ResizablePanel.tsx",
    purpose: "Draggable split-panel layout for editor/inspector canvases.",
  },
  {
    name: "CommandPalette",
    repo: "Simple-Signage",
    path: "src/components/common/CommandPalette.tsx",
    purpose: "Cmd-K fuzzy command + navigation palette shell.",
  },
  {
    name: "CalendarPage / MonthView",
    repo: "smeMaster",
    path: "src/features/calendar/components/CalendarPage.tsx",
    purpose: "Month/week/day calendar with event create/detail modals.",
  },
  {
    name: "TaskKanbanView",
    repo: "smeMaster",
    path: "src/features/tasks/components/TaskKanbanView.tsx",
    purpose: "Drag-and-drop kanban board with columns and cards.",
  },
  {
    name: "StatBox",
    repo: "smeMaster",
    path: "src/features/dashboard/components/StatBox.tsx",
    purpose: "Compact KPI stat tile with label, value and delta.",
  },
  {
    name: "ContactGridView",
    repo: "smeMaster",
    path: "src/features/contacts/components/ContactGridView.tsx",
    purpose: "Entity card grid with bulk selection and inline actions.",
  },
  {
    name: "ThreadKanbanView",
    repo: "smeMaster",
    path: "src/features/mail/components/layout/ThreadKanbanView.tsx",
    purpose: "Pivotable list→kanban view for any record collection.",
  },
  {
    name: "InvoicingDashboard",
    repo: "smeMaster",
    path: "src/features/invoicing/components/InvoicingDashboard.tsx",
    purpose: "Business summary dashboard with revenue and client panels.",
  },
  {
    name: "HealthDashboard",
    repo: "smeMaster",
    path: "src/features/sync/components/HealthDashboard.tsx",
    purpose: "Subsystem health/status dashboard with alerts and sync state.",
  },
  {
    name: "WidgetHelpers",
    repo: "smeMaster",
    path: "src/features/dashboard/components/WidgetHelpers.tsx",
    purpose: "Shared widget scaffolding (loading/empty/error states).",
  },
];

/** A single selectable reference card. Selecting it copies its path so a dev
 * can quickly locate the proven pattern in the sibling repo; an "Add" button
 * records it as a reference in this module's manifest `component_library`. */
function BlueprintCard({
  blueprint,
  onCopy,
  onAdd,
  added,
}: {
  blueprint: ComponentBlueprint;
  onCopy: (b: ComponentBlueprint) => void;
  onAdd: (b: ComponentBlueprint) => void;
  added: boolean;
}) {
  return (
    <div
      className="group flex h-full flex-col items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition-colors hover:border-[var(--ring)] hover:bg-[var(--surface-2)]"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs font-semibold text-[var(--text)]">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <span className="truncate">{blueprint.name}</span>
        </span>
        <button
          type="button"
          onClick={() => onAdd(blueprint)}
          disabled={added}
          title={added ? "Already in this module" : `Add ${blueprint.name} as a reference`}
          className="flex shrink-0 items-center gap-1 rounded-md border border-[var(--accent)] bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {added ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          {added ? "Added" : "Add"}
        </button>
      </div>
      <p className="text-xs leading-snug text-[var(--text-muted)]">
        {blueprint.purpose}
      </p>
      <span className="mt-auto inline-flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
        <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-medium capitalize text-[var(--text)]">
          {blueprint.repo}
        </span>
        <button
          type="button"
          onClick={() => onCopy(blueprint)}
          className="truncate font-mono text-left hover:text-[var(--text)]"
          title={`Copy path: ${blueprint.path}`}
        >
          {blueprint.path}
        </button>
      </span>
    </div>
  );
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

/** A small stat chip used in the hero coverage row. */
function StatChip({
  icon,
  value,
  label,
  to,
}: {
  icon: ReactNode;
  value: number;
  label: string;
  to?: string;
}) {
  const inner = (
    <>
      <span className="text-[var(--text)]">{value}</span>
      <span className="text-[var(--text-muted)]">{label}</span>
      {to && <ArrowRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />}
    </>
  );
  const base =
    "group inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs";
  if (to) {
    return (
      <Link to={to} className={`${base} transition-colors hover:border-[var(--ring)]`}>
        {icon}
        {inner}
      </Link>
    );
  }
  return (
    <span className={base}>
      {icon}
      {inner}
    </span>
  );
}

const TABS = [
  { value: "tables", label: "Tables" },
  { value: "events", label: "Events" },
  { value: "capabilities", label: "Capabilities" },
  { value: "config", label: "Config" },
] as const;

type TabValue = (typeof TABS)[number]["value"];

export function ModulePage() {
  const { id = "" } = useParams();
  const reduce = useReducedMotion();
  const isGlass = useIsGlass();
  const { data: modules } = useModules();
  const [detail, setDetail] = useState<ModuleDetail | null>(null);
  const [tab, setTab] = useState<TabValue>("tables");

  // Per-field live edit values (strings) + dirty/saving/error state.
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // --- Manifest authoring + scaffold state ---
  const [manifestOpen, setManifestOpen] = useState(false);
  const [manifestDraft, setManifestDraft] = useState<string>("");
  const [savingManifest, setSavingManifest] = useState(false);
  const [manifestSaved, setManifestSaved] = useState(false);
  const [addedRefs, setAddedRefs] = useState<ComponentRef[]>([]);
  const [scaffolding, setScaffolding] = useState(false);
  const [scaffolded, setScaffolded] = useState(false);

  // RBAC surfacing (module:control lock). Mirrors Modules.tsx: the Rust
  // `module_start`/`module_stop` commands are guarded by
  // `require_feature(&state, actor, "module:control")`; reflect that boundary.
  const session = useSession((s) => s.session);
  const actorId = session?.user_id ?? "anonymous";
  const [canControl, setCanControl] = useState(true);
  const [rbacChecking, setRbacChecking] = useState(true);
  useEffect(() => {
    let alive = true;
    setRbacChecking(true);
    ipc
      .rbacCheck(actorId, "module:control")
      .then((allowed) => {
        if (alive) setCanControl(allowed);
      })
      .catch(() => {
        if (alive) setCanControl(false);
      })
      .finally(() => {
        if (alive) setRbacChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [actorId]);

  const scaffold = async () => {
    if (!canControl) {
      notify.error(
        "RBAC: module:control required",
        `${detail?.name ?? id} needs the module:control feature.`,
      );
      return;
    }
    if (scaffolding) return;
    setScaffolding(true);
    try {
      await ipc.moduleStart(id);
      setScaffolded(true);
      notify.success("Module scaffolded", `Runtime provisioned for ${id}.`);
    } catch (e) {
      const err = e as AppError;
      const forbidden = err && err.kind === "Forbidden";
      notify.error(
        forbidden ? "RBAC: module:control required" : "Scaffold failed",
        err?.message ?? (e instanceof Error ? e.message : String(e)),
      );
    } finally {
      setScaffolding(false);
    }
  };

  const copyBlueprintPath = (b: ComponentBlueprint) => {
    const text = `${b.repo}/${b.path}`;
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    notify.info("Path copied", `${b.name} → ${text}`);
  };

  const copyManifest = () => {
    const m = buildManifest(detail);
    const text = JSON.stringify(m, null, 2);
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    notify.info("Manifest copied", "Module manifest JSON on clipboard.");
  };

  const saveManifest = async () => {
    if (!canControl) {
      notify.error("RBAC: module:control required", "Saving the manifest needs the module:control feature.");
      return;
    }
    if (savingManifest) return;
    setSavingManifest(true);
    setManifestSaved(false);
    try {
      const parsed = JSON.parse(manifestDraft) as ModuleManifest;
      await ipc.moduleUpdateManifest(id, manifestDraft);
      setManifestSaved(true);
      notify.success("Manifest saved", `Persisted ${parsed.id}.json and rescanned.`);
      // Refresh the live detail so derived views stay in sync.
      try {
        const r = await ipc.moduleManifest(id);
        setDetail(r);
      } catch {
        /* detail refresh is best-effort */
      }
    } catch (e) {
      const err = e as AppError;
      notify.error("Save failed", err?.message ?? (e instanceof Error ? e.message : String(e)));
    } finally {
      setSavingManifest(false);
    }
  };

  // Read the component_library entries currently in the editable draft.
  const readRefs = (): ComponentRef[] => {
    try {
      const m = JSON.parse(manifestDraft) as ModuleManifest;
      return m.component_library ?? [];
    } catch {
      return [];
    }
  };

  // Add a sibling-component blueprint as a reference entry in the manifest's
  // `component_library`. Pure metadata — no code is copied into Master.
  const addBlueprint = async (b: ComponentBlueprint) => {
    if (!canControl) {
      notify.error("RBAC: module:control required", "Adding a reference needs the module:control feature.");
      return;
    }
    const ref: ComponentRef = { name: b.name, source: b.repo, path: b.path, kind: "reference" };
    const current = readRefs();
    if (current.some((r) => r.name === ref.name && r.source === ref.source)) {
      notify.info("Already added", `${b.name} is already in this module's library.`);
      return;
    }
    const next = [...current, ref];
    try {
      const m = JSON.parse(manifestDraft) as ModuleManifest;
      m.component_library = next;
      const draft = JSON.stringify(m, null, 2);
      setManifestDraft(draft);
      setAddedRefs(next);
      await ipc.moduleUpdateManifest(id, draft);
      notify.success("Reference added", `${b.name} added to ${id}'s component library.`);
    } catch (e) {
      const err = e as AppError;
      notify.error("Add failed", err?.message ?? (e instanceof Error ? e.message : String(e)));
    }
  };

  const removeBlueprint = async (name: string, source: string) => {
    const current = readRefs();
    const next = current.filter((r) => !(r.name === name && r.source === source));
    try {
      const m = JSON.parse(manifestDraft) as ModuleManifest;
      m.component_library = next;
      const draft = JSON.stringify(m, null, 2);
      setManifestDraft(draft);
      setAddedRefs(next);
      await ipc.moduleUpdateManifest(id, draft);
      notify.success("Reference removed", `${name} removed from the component library.`);
    } catch (e) {
      const err = e as AppError;
      notify.error("Remove failed", err?.message ?? (e instanceof Error ? e.message : String(e)));
    }
  };

  // Build the canonical ModuleManifest from live detail (read-only authoring
  // view — there is no `ipc.moduleUpdateManifest` binding, so we never persist).
  function buildManifest(d: ModuleDetail | null): ModuleManifest | null {
    if (!d) return null;
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      classification: d.classification,
      capabilities: d.capabilities as Capability[],
      always_active: d.status === "active",
      signature: null,
    };
  }

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setManifestDraft("");
    ipc
      .moduleManifest(id)
      .then((r) => {
        if (alive) {
          setDetail(r);
          const draft = JSON.stringify(buildManifest(r), null, 2);
          setManifestDraft(draft);
          try {
            const m = JSON.parse(draft) as ModuleManifest;
            setAddedRefs(m.component_library ?? []);
          } catch {
            setAddedRefs([]);
          }
        }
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

  // Plugin-platform metadata (Loop 2 / Gate 4): runtime health + manifest tags.
  const { data: moduleHealth } = useModuleHealth();
  const info = modules?.find((m) => m.id === id);
  const health = moduleHealth?.[id];
  const healthBadge = health ? statusToBadge(health) : null;
  const featureFlags = info?.feature_flags ?? [];
  const toolTypes = info?.tool_types ?? [];
  const suites = info?.suites ?? [];

  const tables = detail?.tables ?? [];
  const events = detail?.events ?? [];
  const capabilities = detail?.capabilities ?? [];
  const config = detail?.config_fields ?? [];

  const hasTables = tables.length > 0;
  const firstTable = tables[0] ?? "";

  // Land on a populated tab when the module has no tables.
  useEffect(() => {
    if (detail && tab === "tables" && !hasTables) {
      const next: TabValue = config.length
        ? "config"
        : events.length
          ? "events"
          : "capabilities";
      setTab(next);
    }
    // Only re-evaluate when the manifest settles (detail is the trigger).
  }, [detail]);

  return (
    <PageTransition>
      <div className="space-y-5">
        <PageHeader
          title={detail?.name ?? id}
          description={
            detail?.description ??
            "Module detail — tables, events, capabilities and configuration."
          }
          icon={<Boxes className="h-4 w-4" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/modules"
                className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--ring)] hover:text-[var(--text)]"
              >
                All modules
              </Link>
              {hasTables && (
                <Link
                  to={`/crud?table=${firstTable}`}
                  className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                >
                  <Database className="h-4 w-4" /> Open in Crud Builder
                </Link>
              )}
              <button
                type="button"
                onClick={scaffold}
                disabled={!canControl || rbacChecking || scaffolding}
                title={
                  !rbacChecking && !canControl
                    ? "RBAC: module:control locked"
                    : "Provision runtime (tables/events)"
                }
                className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  !canControl || rbacChecking
                    ? "cursor-not-allowed border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]"
                    : "border-[var(--ring)] bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--ring)]"
                }`}
              >
                {!rbacChecking && !canControl ? (
                  <Lock className="h-4 w-4 text-rose-300" />
                ) : scaffolding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Rocket className="h-4 w-4" />
                )}
                {!rbacChecking && !canControl
                  ? "Locked"
                  : scaffolding
                    ? "Scaffolding…"
                    : scaffolded
                      ? "Scaffolded"
                      : "Scaffold module"}
              </button>
            </div>
          }
        >
          {detail && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-1 text-xs font-medium capitalize ${STATUS_STYLE[status] ?? STATUS_STYLE.registered}`}
              >
                {status}
              </span>
              <span
                className={`rounded-md px-2 py-1 text-xs font-medium capitalize ${CLASSIFICATION_STYLE[detail.classification] ?? CLASSIFICATION_STYLE.optional}`}
              >
                {CLASSIFICATION_LABEL[detail.classification] ?? detail.classification}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                v{detail.version}
              </span>
              <span
                className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs font-medium capitalize text-[var(--text-muted)]"
                title="Transport mode (embedded = in-process, sidecar = separate binary)"
              >
                {detail.mode ?? "embedded"}
              </span>
              {healthBadge && (
                <span
                  className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${healthBadge.pillClass}`}
                  title={healthBadge.title}
                >
                  <span className={`h-2 w-2 rounded-full ${healthBadge.dotClass}`} />
                  {healthBadge.label}
                </span>
              )}
              {info?.architecture && info.architecture !== "embedded" && (
                <span
                  className="rounded-md bg-violet-500/15 px-2 py-1 text-xs font-medium text-violet-300"
                  title={`Plugin architecture: ${info.architecture}`}
                >
                  {info.architecture}
                </span>
              )}
              {suites.map((s) => (
                <span
                  key={s}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]"
                  title={`suite: ${s}`}
                >
                  {s}
                </span>
              ))}
              {featureFlags.length > 0 && (
                <span
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]"
                  title={`Feature flags: ${featureFlags.join(", ")}`}
                >
                  flags: {featureFlags.join(", ")}
                </span>
              )}
              {toolTypes.length > 0 && (
                <span
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]"
                  title={`Tool types: ${toolTypes.join(", ")}`}
                >
                  tools: {toolTypes.join(", ")}
                </span>
              )}
              {/* Coverage stat chips — clickable where a deep link exists. */}
              <span className="mx-1 hidden h-4 w-px bg-[var(--border)] sm:inline-block" />
              <StatChip
                icon={<Table2 className="h-3.5 w-3.5" />}
                value={tables.length}
                label={`table${tables.length === 1 ? "" : "s"}`}
                to={hasTables ? `/crud?table=${firstTable}` : undefined}
              />
              <StatChip
                icon={<Zap className="h-3.5 w-3.5" />}
                value={events.length}
                label={`event${events.length === 1 ? "" : "s"}`}
                to={events.length ? "/automation" : undefined}
              />
              <StatChip
                icon={<KeyRound className="h-3.5 w-3.5" />}
                value={config.length}
                label={`config ${config.length === 1 ? "field" : "fields"}`}
                to={config.length ? "/config" : undefined}
              />
            </div>
          )}
        </PageHeader>

        {!detail ? (
          <Card padding="md" className={isGlass ? " glass-surface" : ""}>
            <EmptyState
              icon={<Boxes className="h-8 w-8" />}
              title="Loading module…"
              description="Reading the manifest from the registry."
            />
          </Card>
        ) : (
          <>
            <Card padding="md" className={isGlass ? " glass-surface" : ""}>
            <button
              type="button"
              onClick={() => setManifestOpen((o) => !o)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                <FileCode2 className="h-4 w-4 text-[var(--accent)]" />
                Manifest
                <span className="text-[11px] font-normal text-[var(--text-muted)]">
                  read-only · copy to clipboard
                </span>
              </span>
              {manifestOpen ? (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>
            {manifestOpen && (
              <div className="mt-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--text-muted)]">
                    Editable <code className="font-mono">ModuleManifest</code> JSON.
                    Save persists <code className="font-mono">{id}.json</code> and
                    rescans the registry.
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setManifestDraft(JSON.stringify(buildManifest(detail), null, 2))}
                      className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition hover:border-[var(--ring)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={copyManifest}
                      className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition hover:border-[var(--ring)]"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </button>
                    <button
                      type="button"
                      disabled={!canControl || savingManifest}
                      onClick={saveManifest}
                      className="flex items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" /> {savingManifest ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
                {manifestSaved && (
                  <p className="mb-2 text-xs font-medium text-emerald-400">✓ Manifest saved & rescanned.</p>
                )}
                <textarea
                  value={manifestDraft}
                  onChange={(e) => {
                    setManifestDraft(e.target.value);
                    setManifestSaved(false);
                  }}
                  spellCheck={false}
                  className="h-72 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text)] outline-none focus:border-[var(--ring)]"
                />
              </div>
            )}
          </Card>

          {/* Component-library reference panel — READ-ONLY blueprints
              enumerated from the sibling repos (Simple-Signage / smeMaster).
              Clicking a card copies its path; no code is imported or copied. */}
          <Card padding="md" className={isGlass ? " glass-surface" : ""}>
            <div className="mb-1 flex items-center gap-2">
              <Library className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Component Library
              </h3>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-300">
                Reference
              </span>
            </div>
            <p className="mb-3 text-xs text-[var(--text-muted)]">
              Proven component blueprints from{" "}
              <span className="font-medium text-[var(--text)]">Simple-Signage</span>{" "}
              and <span className="font-medium text-[var(--text)]">smeMaster</span>.
              Read-only inspiration for composing a module manifest — click a
              card to copy its path; source is never imported into master.
            </p>
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-medium text-[var(--text)]">
                Added to this module ({addedRefs.length})
              </p>
              {addedRefs.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No references yet. Add blueprints below — they're stored as
                  metadata in the manifest <code className="font-mono">component_library</code>{" "}
                  (no code copied into Master).
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {addedRefs.map((r) => (
                    <span
                      key={`${r.source}/${r.name}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)]"
                    >
                      <Check className="h-3 w-3 text-emerald-400" />
                      {r.name}
                      <span className="text-[10px] uppercase text-[var(--text-muted)]">{r.source}</span>
                      <button
                        type="button"
                        onClick={() => removeBlueprint(r.name, r.source)}
                        className="ml-1 text-[var(--text-muted)] hover:text-rose-400"
                        title="Remove reference"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COMPONENT_BLUEPRINTS.map((b) => (
                <BlueprintCard
                  key={`${b.repo}/${b.path}`}
                  blueprint={b}
                  onCopy={copyBlueprintPath}
                  onAdd={addBlueprint}
                  added={addedRefs.some((r) => r.name === b.name && r.source === b.repo)}
                />
              ))}
            </div>
          </Card>

          <SegmentedControl
            options={TABS.map((t) => ({
              value: t.value,
              label: `${t.label}${detail ? ` (${countFor(t.value)})` : ""}`,
            }))}
            value={tab}
            onChange={(v) => setTab(v as TabValue)}
          />

            <div className="mt-4">
              {tab === "tables" && (
                <section>
                  {!hasTables ? (
                    <SectionEmpty
                      icon={<Table2 className="h-4 w-4" />}
                      text="This module declares no tables."
                    />
                  ) : (
                    <StaggerGroup>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {tables.map((t) => (
                          <StaggerItem key={t} layout className="h-full" whileHover={{ y: reduce ? 0 : -4 }}>
                            <Card padding="md" className={`flex h-full flex-col${isGlass ? " glass-surface" : ""}`}>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <Table2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                                  <span className="truncate font-mono text-sm font-semibold text-[var(--text)]">
                                    {t}
                                  </span>
                                </div>
                                <Link
                                  to="/config"
                                  title="Configure this module"
                                  className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--text-muted)] transition hover:border-[var(--ring)] hover:text-[var(--text)]"
                                >
                                  <Settings className="h-3 w-3" />
                                </Link>
                              </div>
                              <p className="mt-1 text-xs text-[var(--text-muted)]">
                                A data surface exposed by this module.
                              </p>
                              <div className="mt-auto pt-3">
                                <Link
                                  to={`/crud?table=${t}`}
                                  className="flex items-center justify-between gap-2 rounded-md bg-[var(--surface-2)] px-3 py-2 text-sm font-medium text-[var(--accent)] transition hover:bg-[var(--ring)]"
                                >
                                  Open in Crud Builder
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                              </div>
                            </Card>
                          </StaggerItem>
                        ))}
                      </div>
                    </StaggerGroup>
                  )}
                </section>
              )}

              {tab === "events" && (
                <section>
                  {events.length === 0 ? (
                    <SectionEmpty
                      icon={<Zap className="h-4 w-4" />}
                      text="No events declared."
                    />
                  ) : (
                    <>
                      <div className="mb-3 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <Workflow className="h-3.5 w-3.5" />
                        Emitted by this module — wire them into{" "}
                        <Link
                          to="/automation"
                          className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                        >
                          Automation <ArrowRight className="h-3 w-3" />
                        </Link>
                        .
                      </div>
                      <StaggerGroup>
                        <div className="flex flex-wrap gap-2">
                          {events.map((e) => (
                            <StaggerItem key={e} layout whileHover={{ y: reduce ? 0 : -4 }}>
                              <Link
                                to="/automation"
                                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--text)] transition-colors hover:border-[var(--ring)] hover:bg-[var(--surface-2)]"
                              >
                                <Zap className="h-3 w-3 text-amber-300" />
                                {e}
                              </Link>
                            </StaggerItem>
                          ))}
                        </div>
                      </StaggerGroup>
                    </>
                  )}
                </section>
              )}

              {tab === "capabilities" && (
                <section>
                  {capabilities.length === 0 ? (
                    <SectionEmpty
                      icon={<Layers className="h-4 w-4" />}
                      text="No capabilities declared."
                    />
                  ) : (
                    <StaggerGroup>
                      <div className="flex flex-wrap gap-2">
                        {capabilities.map((c) => (
                          <StaggerItem key={c} layout whileHover={{ y: reduce ? 0 : -4 }}>
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--surface-2)] px-2.5 py-1 font-mono text-xs text-[var(--text-muted)]">
                              <Layers className="h-3 w-3 text-[var(--accent)]" />
                              {c}
                            </span>
                          </StaggerItem>
                        ))}
                      </div>
                    </StaggerGroup>
                  )}
                </section>
              )}

              {tab === "config" && (
                <section>
                  {config.length === 0 ? (
                    <SectionEmpty
                      icon={<KeyRound className="h-4 w-4" />}
                      text="No config fields."
                    />
                  ) : (
                    <>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span>
                          Values are scoped to{" "}
                          <span className="font-medium text-[var(--text)]">{detail.name}</span>.
                          {hasTables && (
                            <>
                              {" "}Open its tables in{" "}
                              <Link
                                to={`/crud?table=${firstTable}`}
                                className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                              >
                                Crud Builder <ArrowRight className="h-3 w-3" />
                              </Link>
                              .
                            </>
                          )}
                        </span>
                        <Link
                          to="/config"
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--accent)] transition hover:border-[var(--ring)] hover:bg-[var(--surface-2)]"
                        >
                          <Settings className="h-3.5 w-3.5" /> Manage all config
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                      <StaggerGroup>
                        <dl className={`divide-y divide-[var(--border)] overflow-hidden rounded-md border border-[var(--border)]${isGlass ? " glass-surface" : ""}`}>
                          {config.map((f) => (
                            <StaggerItem key={f.key} layout>
                              <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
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
                            </StaggerItem>
                          ))}
                        </dl>
                      </StaggerGroup>
                    </>
                  )}
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </PageTransition>
  );

  function countFor(t: TabValue): number {
    switch (t) {
      case "tables":
        return tables.length;
      case "events":
        return events.length;
      case "capabilities":
        return capabilities.length;
      case "config":
        return config.length;
    }
  }
}

export default ModulePage;
