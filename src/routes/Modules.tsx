import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, FilePlus2, CheckCircle2, Wand2, Boxes, Search } from "lucide-react";
import { ipc } from "@/bindings/internal";
import { useModules, useEntitlement } from "@/hooks";
import { notify, useNotify } from "@/stores/notifications";
import { z } from "zod";
import { Paywall } from "@/components/Paywall";
import { ModuleCard } from "@/components/modules/ModuleCard";
import { SetupWizard } from "@/components/modules/SetupWizard";
import { StaggerGroup, StaggerItem } from "@/components/ui/PageTransition";
import { PageHeader } from "@/components/ui/PageHeader";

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
  const { data: modules, isLoading, refetch } = useModules();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [imported, setImported] = useState<string[]>([]);
  const [paywall, setPaywall] = useState<{ feature: string; tier: "pro" | "enterprise" } | null>(null);
  const [query, setQuery] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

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

  const install = (id: string, name: string) => {
    const tier = MODULE_TIER[id];
    if (tier && !useEntitlement(`${id}_enable`)) {
      setPaywall({ feature: `${id}_enable`, tier });
      return;
    }
    runLifecycle(id, name, "start");
  };

  const importFile = async (file: File) => {
    const id = notify.progress("Importing module", file.name);
    const n = useNotify.getState();
    try {
      const text = await file.text();
      const parsed = manifestSchema.parse(JSON.parse(text));
      n.update(id, { message: `Validated ${parsed.id}`, progress: 70 });
      await new Promise((r) => setTimeout(r, 400));
      setImported((p) => [...p, parsed.id]);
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
      !query ||
      m.name.toLowerCase().includes(query.toLowerCase()) ||
      m.id.toLowerCase().includes(query.toLowerCase()),
  );

  const activeCount = (modules ?? []).filter((m) => m.status === "active").length;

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

      {isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      )}

      {!isLoading && (modules?.length ?? 0) === 0 && (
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

      {!isLoading && (modules?.length ?? 0) > 0 && filtered.length === 0 && (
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

      <StaggerGroup>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {filtered.map((m) => (
              <StaggerItem key={m.id} layout>
                <ModuleCard
                  module={m}
                  tier={MODULE_TIER[m.id]}
                  onChoose={() => install(m.id, m.name)}
                  onRestart={() => runLifecycle(m.id, m.name, "restart")}
                  onStop={() => runLifecycle(m.id, m.name, "stop")}
                />
              </StaggerItem>
            ))}
          </AnimatePresence>
        </div>
      </StaggerGroup>

      <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
        <FilePlus2 className="h-3.5 w-3.5" /> Enter a manifest id to scaffold a new module (UI ready, backend stubbed).
      </p>

      <AnimatePresence>
        {wizardOpen && (
          <SetupWizard modules={modules ?? []} onClose={() => setWizardOpen(false)} onActivate={activate} />
        )}
      </AnimatePresence>

      {paywall && (
        <Paywall feature={paywall.feature} requiredTier={paywall.tier} onClose={() => setPaywall(null)} />
      )}
    </div>
  );
}
