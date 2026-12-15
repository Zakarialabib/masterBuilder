import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, FilePlus2, CheckCircle2, Wand2, Boxes, Search, Store, Download, Network, ListOrdered, Play, Lock, Wrench, Pencil } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { CatalogEntry, ModuleClassification, ModuleInfo, ModuleDetail, ConfigField } from "@/bindings/internal";
import { useModules, useModuleHealth, useEntitlement, useConfig } from "@/hooks";
import { notify, useNotify } from "@/stores/notifications";
import { useSession } from "@/stores";
import { topoOrder } from "@/lib/topoOrder";
import { z } from "zod";
import { moduleManifestSchema, formatZodError, type ModuleManifestOutput } from "@/lib/manifest";
import { Paywall } from "@/components/Paywall";
import { ModuleCard } from "@/components/modules/ModuleCard";
import { SetupWizard } from "@/components/modules/SetupWizard";
import { StaggerGroup, StaggerItem } from "@/components/ui/PageTransition";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { ValidatedForm } from "@/components/data/ValidatedForm";
import type { FieldSchema } from "@/components/data/validation";

/// Module id → required tier, mirroring the Rust `FEATURE_TIERS` map.
const MODULE_TIER: Record<string, "pro" | "enterprise"> = {
  ai: "pro",
  vault: "pro",
  deliverability: "pro",
};

const manifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  manifest_version: z.number().optional(),
  version: z.string().optional(),
});

export function Modules() {
  const navigate = useNavigate();
  const { data: modules, isLoading, refetch } = useModules();
  const { data: moduleHealth } = useModuleHealth();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ModuleDetail | null>(null);
  const [imported, setImported] = useState<string[]>([]);
  const [paywall, setPaywall] = useState<{ feature: string; tier: "pro" | "enterprise" } | null>(null);
  const [query, setQuery] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Suite-aware filtering: derive the available suites from the manifests and
  // default the filter to the workspace's AppConfig.active_suite when that
  // suite actually exists in the corpus ("business" | "infrastructure" | ...).
  const configQuery = useConfig();
  const activeSuite = configQuery.query.data?.active_suite;
  const [suiteFilter, setSuiteFilter] = useState<string>("all");
  const [suiteAutoSet, setSuiteAutoSet] = useState(false);

  // R capstone (first slice): Catalog tab — surface catalog-available modules
  // so the user can install them from the Modules page too.
  const [view, setView] = useState<"installed" | "catalog">("installed");
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      setCatalog(await ipc.catalogList());
    } catch (e) {
      notify.error("Failed to load catalog", String(e));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === "catalog") loadCatalog();
  }, [view, loadCatalog]);

  const installFromCatalog = async (entry: CatalogEntry) => {
    const id = notify.progress("Installing module", entry.name);
    const n = useNotify.getState();
    try {
      n.update(id, { message: "Provisioning from catalog…", progress: 40 });
      await ipc.catalogInstall(entry.id);
      n.update(id, { message: "Activating module…", progress: 80 });
      try {
        await ipc.moduleEnsureActive(entry.id);
      } catch {
        /* activation is best-effort */
      }
      n.update(id, { progress: 100 });
      notify.success("Module installed", entry.name);
      await Promise.all([refetch(), loadCatalog()]);
    } catch (e) {
      notify.error("Install failed", String(e instanceof Error ? e.message : e));
    } finally {
      setTimeout(() => n.dismiss(id), 700);
    }
  };

  const classificationLabel: Record<ModuleClassification, string> = {
    infrastructure: "Infrastructure",
    optional: "Optional",
    app: "App",
  };

  const runInstallFlow = async (title: string, steps: string[]): Promise<void> => {
    const id = notify.progress(title, steps[0]);
    const n = useNotify.getState();
    try {
      for (let i = 0; i < steps.length; i++) {
        n.update(id, { message: steps[i], progress: Math.round(((i + 1) / steps.length) * 100) });
        await new Promise((r) => setTimeout(r, 350));
      }
      n.update(id, { progress: 100 });
      notify.success(title, "Done");
    } catch (e) {
      notify.error(`${title} failed`, String(e));
      throw e;
    } finally {
      setTimeout(() => n.dismiss(id), 700);
    }
  };

  const runLifecycle = async (id: string, name: string, action: "start" | "stop" | "restart") => {
    if (!canControl) {
      notify.error("RBAC: module:control required", `${name} needs the module:control feature.`);
      return;
    }
    const verb = action === "start" ? "Starting" : action === "stop" ? "Stopping" : "Restarting";
    try {
      if (action === "start") await ipc.moduleStart(id);
      else if (action === "stop") await ipc.moduleStop(id);
      else await ipc.moduleRestart(id);
      await runInstallFlow(`${verb} ${name}`, [
        "Resolving dependencies…",
        "Wiring IPC surface…",
        action === "stop" ? "Stopping subsystem…" : "Starting subsystem…",
      ]);
      refetch();
    } catch {
      /* toast already shown */
    }
  };

  const activate = (id: string) => runLifecycle(id, id, "start");

  // Builder-only "Scaffold": provision a module's runtime (DB tables / events)
  // via start(), then drop the dev into the module's builder page. Reuses the
  // same start flow + RBAC gating as runLifecycle.
  const scaffold = async (id: string) => {
    await runLifecycle(id, id, "start");
    navigate(`/modules/${id}`);
  };

  const openBuilder = async (m: ModuleInfo) => {
    try {
      const d = await ipc.moduleManifest(m.id);
      setEditingModule(d);
      setBuilderOpen(true);
    } catch (e) {
      notify.error("Could not load module manifest", String(e));
    }
  };

  // RBAC surfacing (module:control lock). The Rust `module_start`/`module_stop`
  // / `module_restart` commands are guarded by `require_feature(&state, actor,
  // "module:control")`; we reflect that boundary in the UI.
  const session = useSession((s) => s.session);
  const actorId = session?.user_id ?? "anonymous";
  const [canControl, setCanControl] = useState<boolean>(true);
  const [rbacChecking, setRbacChecking] = useState<boolean>(true);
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

  // Topological boot order (UI mirror of Rust topo_order). Computed from the
  // modules' depends_on graph; cycles fall back to stable order.
  const orderedIds = useMemo(
    () => topoOrder((modules ?? []).map((m) => ({ id: m.id, depends_on: m.depends_on }))),
    [modules],
  );
  const moduleById = useMemo(
    () => new Map((modules ?? []).map((m) => [m.id, m] as const)),
    [modules],
  );

  // Start all modules sequentially in topological order (dependencies first).
  const [startingAll, setStartingAll] = useState(false);
  const startAllOrdered = async () => {
    if (!canControl || startingAll) return;
    setStartingAll(true);
    let started = 0;
    const failed: string[] = [];
    const nameOf = (id: string) => moduleById.get(id)?.name ?? id;
    try {
      for (const id of orderedIds) {
        const m = moduleById.get(id);
        if (m && m.status === "active") {
          started++;
          continue;
        }
        try {
          await ipc.moduleStart(id);
          started++;
        } catch (e) {
          failed.push(id);
          notify.error(`Failed to start ${nameOf(id)}`, String(e instanceof Error ? e.message : e));
        }
      }
      await refetch();
      if (failed.length === 0) {
        notify.success("Started all modules", `Booted ${started} in topological order.`);
      } else {
        notify.error(
          "Some modules failed to start",
          `${started} ok, ${failed.length} failed: ${failed.map(nameOf).join(", ")}`,
        );
      }
    } finally {
      setStartingAll(false);
    }
  };

  const install = (id: string, name: string) => {
    const tier = MODULE_TIER[id];
    if (tier && !useEntitlement(`${id}_enable`)) {
      setPaywall({ feature: `${id}_enable`, tier });
      return;
    }
    runLifecycle(id, name, "start");
  };

  // Bulk "Scaffold all": provision every module in topological order, then
  // open the builder hub so the dev sees their scaffolded modules.
  const scaffoldAll = async () => {
    if (!canControl || startingAll) return;
    await startAllOrdered();
    navigate("/modules");
  };

  const importFile = async (file: File) => {
    const id = notify.progress("Importing module", file.name);
    const n = useNotify.getState();
    try {
      const text = await file.text();
      const parsed = manifestSchema.parse(JSON.parse(text));
      n.update(id, { message: `Validated ${parsed.id}`, progress: 70 });
      await ipc.moduleUpdateManifest(parsed.id, JSON.stringify(parsed));
      n.update(id, { progress: 100 });
      notify.success("Module imported", parsed.id);
      refetch();
    } catch (e) {
      notify.error("Import failed", String(e instanceof Error ? e.message : e));
    } finally {
      setTimeout(() => n.dismiss(id), 700);
    }
  };

  const filtered = (modules ?? []).filter(
    (m) =>
      (!query ||
        m.name.toLowerCase().includes(query.toLowerCase()) ||
        m.id.toLowerCase().includes(query.toLowerCase())) &&
      // Suite-aware filter: "all" shows everything; a specific suite shows
      // modules that declare it in `suites` plus untagged modules (no suites
      // field = universal, e.g. foreign/legacy manifests).
      (suiteFilter === "all" || !m.suites || m.suites.length === 0 || m.suites.includes(suiteFilter)),
  );

  const activeCount = (modules ?? []).filter((m) => m.status === "active").length;

  // All suites declared across the corpus (sorted, stable) for the filter pills.
  const availableSuites = useMemo(() => {
    const s = new Set<string>();
    for (const m of modules ?? []) for (const suite of m.suites ?? []) s.add(suite);
    return Array.from(s).sort();
  }, [modules]);

  // One-time default: follow AppConfig.active_suite once modules + config load.
  useEffect(() => {
    if (suiteAutoSet || !activeSuite) return;
    if (availableSuites.includes(activeSuite)) setSuiteFilter(activeSuite);
    setSuiteAutoSet(true);
  }, [suiteAutoSet, activeSuite, availableSuites]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Modules"
        description="Discover, activate and trust the building blocks of your workspace. The catalog is sourced from module-manifests/."
        icon={<Boxes className="h-4 w-4" />}
        meta={
          <>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{activeCount}</span> active
            </span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{modules?.length ?? 0}</span> discovered
            </span>
            <span
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
                rbacChecking
                  ? "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]"
                  : canControl
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
              title={
                rbacChecking
                  ? "Checking RBAC…"
                  : canControl
                    ? `RBAC enforced — actor "${actorId}" has module:control`
                    : `RBAC enforced — actor "${actorId}" lacks module:control`
              }
            >
              {!rbacChecking && !canControl && <Lock className="h-3.5 w-3.5" />}
              RBAC: module:control {rbacChecking ? "…" : canControl ? "ok" : "locked"}
            </span>
          </>
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setWizardOpen(true)}
              className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              <Wand2 className="h-4 w-4" /> Setup wizard
            </button>
            <button
              onClick={() => {
                setEditingModule(null);
                setBuilderOpen(true);
              }}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--ring)]"
            >
              <FilePlus2 className="h-4 w-4" /> New module
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--ring)]"
            >
              <Upload className="h-4 w-4" /> Import
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importFile(f);
                e.target.value = "";
              }}
            />
          </div>
        }
      >
        <div className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or id…"
            className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>
      </PageHeader>

      {/* R capstone: tab toggle between installed modules and the catalog. */}
      <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-1">
        <button
          onClick={() => setView("installed")}
          className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition ${
            view === "installed"
              ? "bg-[var(--accent)] text-white"
              : "text-[var(--text-muted)] hover:bg-[var(--ring)]"
          }`}
        >
          <Boxes className="h-4 w-4" /> Installed
        </button>
        <button
          onClick={() => setView("catalog")}
          className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition ${
            view === "catalog"
              ? "bg-[var(--accent)] text-white"
              : "text-[var(--text-muted)] hover:bg-[var(--ring)]"
          }`}
        >
          <Store className="h-4 w-4" /> Catalog
        </button>
        {view === "installed" && availableSuites.length > 0 && (
          <div className="ml-auto flex items-center gap-1 pr-1" title="Filter modules by app suite (defaults to the workspace's active suite)">
            {["all", ...availableSuites].map((s) => (
              <button
                key={s}
                onClick={() => setSuiteFilter(s)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  suiteFilter === s
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-muted)] hover:bg-[var(--ring)]"
                }`}
              >
                {s === "all" ? "All suites" : s}
                {s !== "all" && s === activeSuite && (
                  <span className="ml-1 opacity-70">•</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Topological boot order (UI mirror of Rust topo_order). Shows the
          dependency-ordered startup sequence + a Start-all-ordered action. */}
      {view === "installed" && (modules?.length ?? 0) > 0 && (
        <BootOrderPanel
          orderedIds={orderedIds}
          moduleById={moduleById}
          canControl={canControl}
          rbacChecking={rbacChecking}
          startingAll={startingAll}
          onStartAllOrdered={startAllOrdered}
          onScaffoldAll={scaffoldAll}
        />
      )}

      {imported.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap gap-2 text-xs"
        >
          {imported.map((id) => (
            <span
              key={id}
              className="flex items-center gap-1 rounded bg-emerald-600/20 px-2 py-1 text-emerald-300"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> {id}
            </span>
          ))}
        </motion.div>
      )}

      {view === "installed" && isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      )}

      {view === "installed" && !isLoading && (modules?.length ?? 0) === 0 && (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Boxes className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-[var(--text)]">No modules discovered</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-muted)]">
            Drop JSON files into <code className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">module-manifests/</code>{" "}
            and click <em>Rescan</em> to populate the catalog. The core modules
            (db, auth, automation) are always available.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              onClick={() => refetch()}
              className="rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              Rescan manifests
            </button>
            <button
              onClick={() => setWizardOpen(true)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-4 py-1.5 text-sm hover:bg-[var(--ring)]"
            >
              <Wand2 className="mr-1 inline h-4 w-4" /> Run setup wizard
            </button>
          </div>
        </div>
      )}

      {view === "installed" && !isLoading && (modules?.length ?? 0) > 0 && filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No modules match <span className="font-medium text-[var(--text)]">"{query}"</span>.
          </p>
          <button
            onClick={() => setQuery("")}
            className="mt-3 text-xs text-[var(--accent)] hover:underline"
          >
            Clear filter
          </button>
        </div>
      )}

      {view === "installed" && (
        <StaggerGroup>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence>
              {filtered.map((m) => (
                <StaggerItem key={m.id} layout>
                  <div className="relative">
                    <ModuleCard
                      module={m}
                      tier={MODULE_TIER[m.id]}
                      health={moduleHealth?.[m.id]}
                      onChoose={() => install(m.id, m.name)}
                      onScaffold={() => scaffold(m.id)}
                      onDetails={() => navigate(`/modules/${m.id}`)}
                      onRestart={() => runLifecycle(m.id, m.name, "restart")}
                      onStop={() => runLifecycle(m.id, m.name, "stop")}
                      onEdit={() => openBuilder(m)}
                    />
                    {!canControl && (
                      <div
                        className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-2xl bg-black/55 backdrop-blur-[1px]"
                        title={`RBAC: module:control required to control "${m.name}"`}
                      >
                        <Lock className="h-5 w-5 text-rose-300" />
                        <span className="text-[10px] font-medium uppercase tracking-wide text-rose-200">
                          Needs module:control
                        </span>
                      </div>
                    )}
                  </div>
                </StaggerItem>
              ))}
            </AnimatePresence>
          </div>
        </StaggerGroup>
      )}

      {/* R capstone: Catalog tab — installable modules from ipc.catalogList(). */}
      {view === "catalog" && (
        <CatalogList
          entries={catalog}
          loading={catalogLoading}
          query={query}
          classificationLabel={classificationLabel}
          onInstall={installFromCatalog}
          onReload={loadCatalog}
        />
      )}

      <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
        <FilePlus2 className="h-3.5 w-3.5" /> Enter a manifest id to scaffold a new module (UI ready, backend stubbed).
      </p>

      <AnimatePresence>
        {wizardOpen && (
          <SetupWizard modules={modules ?? []} onClose={() => setWizardOpen(false)} onActivate={activate} />
        )}
      </AnimatePresence>

      <ModuleBuilderModal
        open={builderOpen}
        initial={editingModule}
        onClose={() => {
          setBuilderOpen(false);
          setEditingModule(null);
        }}
        onSaved={() => refetch()}
      />

      {paywall && (
        <Paywall feature={paywall.feature} requiredTier={paywall.tier} onClose={() => setPaywall(null)} />
      )}
    </div>
  );
}

function ModuleBuilderModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: ModuleDetail | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Per-module config schema editor: a repeatable list of { key, label, type,
  // required, hint } entries. Rendered by ValidatedForm's repeatable field with
  // inline per-sub-field validation. The constructed manifest is later validated
  // against `moduleManifestSchema` (which enforces the config_field shape).
  const configFieldsField: FieldSchema = {
    name: "config_fields",
    label: "Config fields",
    type: "repeatable",
    nullable: true,
    help: "Per-module configuration schema. Each entry: a snake_case key, label, type and optional required/hint.",
    fields: [
      { name: "key", label: "Key", type: "text", nullable: false, placeholder: "snake_case_key" },
      { name: "label", label: "Label", type: "text", nullable: false },
      {
        name: "type",
        label: "Type",
        type: "select",
        nullable: false,
        options: [
          { value: "string", label: "String" },
          { value: "number", label: "Number" },
          { value: "boolean", label: "Boolean" },
          { value: "select", label: "Select" },
          { value: "secret", label: "Secret" },
        ],
      },
      { name: "required", label: "Required", type: "boolean", nullable: true },
      { name: "hint", label: "Hint", type: "text", nullable: true },
    ],
  };

  const fields: FieldSchema[] = [
    {
      name: "id",
      label: "Module id",
      type: "text",
      nullable: false,
      help: "Stable module id (snake_case)",
      validation: {
        pattern: "^[a-z][a-z0-9_]*$",
        patternMessage: "Use snake_case, e.g. my_module",
      },
    },
    {
      name: "name",
      label: "Display name",
      type: "text",
      nullable: false,
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      nullable: true,
    },
    {
      name: "classification",
      label: "Classification",
      type: "select",
      nullable: false,
      options: [
        { value: "infrastructure", label: "Infrastructure" },
        { value: "optional", label: "Optional" },
        { value: "app", label: "App" },
      ],
    },
    {
      name: "capabilities",
      label: "Capabilities",
      type: "text",
      nullable: true,
      help: "Comma-separated capability names, e.g. db:read, module:control",
    },
    configFieldsField,
  ];

  const initialValues: Record<string, unknown> | undefined = initial
    ? {
        id: initial.id,
        name: initial.name,
        description: initial.description ?? "",
        classification: initial.classification,
        capabilities: (initial.capabilities ?? []).join(", "),
        config_fields: (initial.config_fields ?? []).map((c) => ({
          key: c.key,
          label: c.label,
          type: c.type,
          required: c.required ?? false,
          hint: c.hint ?? "",
        })),
      }
    : undefined;

  const onSubmit = async (values: Record<string, unknown>) => {
    const id = initial ? initial.id : String(values.id);
    const configFields = (Array.isArray(values.config_fields) ? values.config_fields : []) as ConfigField[];

    // Build the manifest from the form values, then validate it against the
    // canonical zod schema BEFORE persisting. Invalid manifests (bad id, missing
    // name, malformed config_fields) are caught client-side with a clear message
    // in the form's error banner instead of round-tripping to Rust.
    const manifest: ModuleManifestOutput = {
      id,
      name: String(values.name),
      description: values.description ? String(values.description) : undefined,
      manifest_version: 1,
      version: "0.1.0",
      classification: String(values.classification) as ModuleClassification,
      capabilities: String(values.capabilities ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      config_fields: configFields,
    };

    const parsed = moduleManifestSchema.safeParse(manifest);
    if (!parsed.success) {
      // Surfaced by ValidatedForm's existing error banner (onSubmit rethrows).
      throw new Error(formatZodError(parsed.error));
    }

    const json = JSON.stringify(parsed.data, null, 2);
    await ipc.moduleUpdateManifest(id, json);
    if (!initial) {
      try {
        await ipc.moduleEnsureActive(id);
      } catch (e) {
        notify.error("Failed to activate module", String(e instanceof Error ? e.message : e));
      }
    }
    notify.success(initial ? "Module updated" : "Module created", id);
    onSaved();
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit module" : "New module"}>
      <ValidatedForm
        fields={fields}
        initial={initialValues}
        onSubmit={onSubmit}
        onCancel={onClose}
        submitLabel={initial ? "Save changes" : "Create module"}
      />
    </Modal>
  );
}

/// Catalog browser sub-view used by the "Catalog" tab. Pure/presentational so
/// it stays testable; all data fetching lives in `Modules` (loadCatalog).
interface CatalogListProps {
  entries: CatalogEntry[];
  loading: boolean;
  query: string;
  classificationLabel: Record<ModuleClassification, string>;
  onInstall: (entry: CatalogEntry) => void;
  onReload: () => void;
}

function CatalogList({
  entries,
  loading,
  query,
  classificationLabel,
  onInstall,
  onReload,
}: CatalogListProps) {
  const filtered = entries.filter(
    (e) =>
      !query ||
      e.name.toLowerCase().includes(query.toLowerCase()) ||
      e.id.toLowerCase().includes(query.toLowerCase()),
  );

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-40 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
          />
        ))}
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
          <Store className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-semibold text-[var(--text)]">
          {entries.length === 0 ? "No catalog modules found" : "No modules match your filter"}
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-muted)]">
          {entries.length === 0
            ? "The catalog directory is empty. Drop module manifests to populate it, or run the setup wizard."
            : "No catalog entries match the current search."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            onClick={onReload}
            className="rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            Reload catalog
          </button>
        </div>
      </div>
    );
  }

  return (
    <StaggerGroup>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence>
          {filtered.map((e) => (
            <StaggerItem key={e.id} layout>
              <div className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-xl shadow-black/30 backdrop-blur-xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-neutral-50">{e.name}</div>
                    <div className="mt-0.5 text-xs text-neutral-500">
                      {e.id} · v{e.version}
                    </div>
                  </div>
                  <span className="rounded bg-neutral-800/80 px-2 py-0.5 text-xs uppercase tracking-wide text-neutral-400">
                    {classificationLabel[e.classification] ?? e.classification}
                  </span>
                </div>

                <p className="mt-3 text-sm text-neutral-400">{e.description}</p>

                <div className="mt-4 flex items-center justify-between">
                  {e.installed ? (
                    <span className="flex items-center gap-1 text-xs text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Installed
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)]">Not installed</span>
                  )}
                  {!e.installed && (
                    <button
                      onClick={() => onInstall(e)}
                      className="flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white transition hover:bg-emerald-500"
                    >
                      <Download className="h-3.5 w-3.5" /> Install
                    </button>
                  )}
                </div>
              </div>
            </StaggerItem>
          ))}
        </AnimatePresence>
      </div>
    </StaggerGroup>
    );
    }

    /// Boot Order panel — surfaces the topological startup sequence (UI mirror of
    /// the Rust `topo_order`) and offers a sequential "Start all (ordered)" action.
    /// Pure/presentational; all state comes from `Modules`.
    interface BootOrderPanelProps {
    orderedIds: string[];
    moduleById: Map<string, ModuleInfo>;
    canControl: boolean;
    rbacChecking: boolean;
    startingAll: boolean;
    onStartAllOrdered: () => void;
    onScaffoldAll: () => void;
    }

    function BootOrderPanel({
    orderedIds,
    moduleById,
    canControl,
    rbacChecking,
    startingAll,
    onStartAllOrdered,
    onScaffoldAll,
    }: BootOrderPanelProps) {
    const [open, setOpen] = useState(true);
    return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-xl shadow-black/30 backdrop-blur-xl">
    <div className="flex items-center justify-between gap-3">
    <button
      onClick={() => setOpen((o) => !o)}
      className="flex items-center gap-2 text-left"
    >
      <Network className="h-4 w-4 text-[var(--accent)]" />
      <span className="font-semibold text-neutral-50">Boot Order</span>
      <span className="text-xs text-neutral-500">
        {orderedIds.length} module{orderedIds.length === 1 ? "" : "s"} · dependency-ordered
      </span>
    </button>
    <button
      onClick={onStartAllOrdered}
      disabled={!canControl || rbacChecking || startingAll || orderedIds.length === 0}
      title={
        !canControl
          ? "RBAC: module:control required"
          : rbacChecking
            ? "Checking permissions…"
            : "Start all modules in topological order"
      }
      className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {startingAll ? (
        <>
          <ListOrdered className="h-3.5 w-3.5 animate-pulse" /> Starting…
        </>
      ) : !canControl ? (
        <>
          <Lock className="h-3.5 w-3.5" /> Start all (locked)
        </>
      ) : (
        <>
          <Play className="h-3.5 w-3.5" /> Start all (ordered)
        </>
      )}
    </button>
    <button
      onClick={onScaffoldAll}
      disabled={!canControl || rbacChecking || startingAll || orderedIds.length === 0}
      title={
        !canControl
          ? "RBAC: module:control required"
          : rbacChecking
            ? "Checking permissions…"
            : "Scaffold (provision) all modules in topological order, then open the builder"
      }
      className="flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Wrench className="h-3.5 w-3.5" /> Scaffold all
    </button>
    </div>

    {open && (
    <ol className="mt-3 space-y-1.5">
      {orderedIds.map((id, i) => {
        const m = moduleById.get(id);
        const deps = (m?.depends_on ?? []).filter((d) => moduleById.has(d));
        return (
          <li
            key={id}
            className="flex items-center gap-3 rounded-md border border-white/5 bg-white/[0.02] px-3 py-2"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/20 text-xs font-semibold text-[var(--accent)]">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium text-neutral-100">{m?.name ?? id}</span>
                <span className="shrink-0 text-[10px] text-neutral-500">{id}</span>
                {m?.status === "active" && (
                  <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> active
                  </span>
                )}
              </div>
              {deps.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-neutral-500">needs:</span>
                  {deps.map((d) => (
                    <span
                      key={d}
                      className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300"
                    >
                      {moduleById.get(d)?.name ?? d}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
    )}
    </div>
    );
    }
