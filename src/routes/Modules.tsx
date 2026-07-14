import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, FilePlus2, CheckCircle2, Wand2 } from "lucide-react";
import { ipc } from "@/bindings/internal";
import { useModules, useEntitlement } from "@/hooks";
import { notify, useNotify } from "@/stores/notifications";
import { z } from "zod";
import { Paywall } from "@/components/Paywall";
import { ModuleCard } from "@/components/modules/ModuleCard";
import { SetupWizard } from "@/components/modules/SetupWizard";
import { StaggerGroup, StaggerItem } from "@/components/ui/PageTransition";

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-50">Modules</h1>
          <p className="text-sm text-neutral-500">
            Discover, activate and trust the building blocks of your workspace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setWizardOpen(true)}
            className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-lg shadow-violet-900/30 transition hover:from-violet-500 hover:to-indigo-500"
          >
            <Wand2 className="h-4 w-4" /> Setup wizard
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1 rounded-lg bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 transition hover:bg-neutral-700"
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
      </div>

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
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          ))}
        </div>
      )}

      {!isLoading && (!modules || modules.length === 0) && (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-10 text-center">
          <p className="text-neutral-400">
            No module manifests scanned. Drop JSON files into{" "}
            <code className="rounded bg-neutral-800 px-1">module-manifests/</code> and rescan.
          </p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-lg bg-violet-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-violet-500"
          >
            Rescan
          </button>
        </div>
      )}

      <StaggerGroup>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {modules?.map((m) => (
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

      <p className="flex items-center gap-1 text-xs text-neutral-600">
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
