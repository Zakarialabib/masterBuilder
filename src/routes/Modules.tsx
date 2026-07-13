import { useRef, useState } from "react";
import { Download, Upload, PlayCircle, FilePlus2, CheckCircle2, Lock } from "lucide-react";
import { ipc } from "@/bindings/internal";
import { useModules, useEntitlement } from "@/hooks";
import { notify, useNotify } from "@/stores/notifications";
import { z } from "zod";
import { Paywall } from "@/components/Paywall";

/// Module id → required tier, mirroring the Rust `FEATURE_TIERS` map.
const MODULE_TIER: Record<string, "pro" | "enterprise"> = {
  ai: "pro",
  vault: "pro",
  deliverability: "pro",
};

const statusColor: Record<string, string> = {
  active: "bg-emerald-500",
  registered: "bg-neutral-500",
  starting: "bg-amber-500",
  stopping: "bg-amber-500",
  stopped: "bg-neutral-700",
  failed: "bg-red-500",
};

/** Simulate a staged install with a progress toast. Real backend wiring lands
 *  when the module lifecycle is implemented; the UX is already correct. */
async function runInstallFlow(
  title: string,
  steps: string[]
): Promise<void> {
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
}

const manifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  manifest_version: z.number().optional(),
  version: z.string().optional(),
});

export function Modules() {
  const { data: modules, isLoading, refetch } = useModules();
  const [imported, setImported] = useState<string[]>([]);
  const [paywall, setPaywall] = useState<{ feature: string; tier: "pro" | "enterprise" } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
      // In production this would copy into module-manifests/ and rescan.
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

  const loadDemo = async () => {
    try {
      await runInstallFlow("Loading demo module", [
        "Fetching bundled demo…",
        "Registering manifest…",
        "Seeding samples…",
      ]);
      setImported((p) => (p.includes("demo_signage") ? p : [...p, "demo_signage"]));
    } catch {
      /* toast already shown */
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Modules</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={loadDemo}
            className="flex items-center gap-1 rounded bg-sky-600 px-3 py-1.5 text-sm hover:bg-sky-500"
          >
            <PlayCircle className="h-4 w-4" /> Load demo
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1 rounded bg-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-600"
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
        <div className="flex flex-wrap gap-2 text-xs">
          {imported.map((id) => (
            <span key={id} className="flex items-center gap-1 rounded bg-emerald-600/20 px-2 py-1 text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> {id}
            </span>
          ))}
        </div>
      )}

      {isLoading && <p className="text-neutral-400">Loading…</p>}
      {!isLoading && (!modules || modules.length === 0) && (
        <p className="text-neutral-500">
          No module manifests scanned. Drop JSON files into{" "}
          <code className="rounded bg-neutral-800 px-1">module-manifests/</code> and restart.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {modules?.map((m) => (
          <div key={m.id} className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-medium flex items-center gap-2">
                  {m.name}
                  {MODULE_TIER[m.id] && (
                    <span className="flex items-center gap-0.5 rounded bg-amber-500/20 px-1 text-[10px] uppercase text-amber-300">
                      <Lock className="h-3 w-3" /> Pro
                    </span>
                  )}
                </div>
                <div className="text-xs text-neutral-500">
                  {m.id} · v{m.version}
                </div>
              </div>
              <span className={`h-2.5 w-2.5 rounded-full ${statusColor[m.status] ?? "bg-neutral-500"}`} />
            </div>
            {/* Phase Q: signature + capability surface */}
            <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
              <span
                className={`rounded px-1.5 py-0.5 ${
                  m.signed
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-neutral-700 text-neutral-400"
                }`}
                title="Ed25519 manifest signature"
              >
                {m.signed ? "signed" : "unsigned"}
              </span>
              {m.capabilities.map((c) => (
                <span key={c} className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                  {c}
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs uppercase">{m.classification}</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-400">{m.status}</span>
                {m.status === "active" ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => runLifecycle(m.id, m.name, "restart")}
                      className="rounded bg-amber-600 px-2 py-1 text-xs hover:bg-amber-500"
                      title="restart"
                    >
                      Restart
                    </button>
                    <button
                      onClick={() => runLifecycle(m.id, m.name, "stop")}
                      className="rounded bg-rose-600 px-2 py-1 text-xs hover:bg-rose-500"
                      title="stop"
                    >
                      Stop
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => install(m.id, m.name)}
                    className="flex items-center gap-1 rounded bg-violet-600 px-2 py-1 text-xs hover:bg-violet-500"
                    title="choose / start"
                  >
                    <Download className="h-3.5 w-3.5" /> Choose
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="flex items-center gap-1 text-xs text-neutral-600">
        <FilePlus2 className="h-3.5 w-3.5" /> Enter a manifest id to scaffold a new module (UI ready, backend stubbed).
      </p>

      {paywall && (
        <Paywall
          feature={paywall.feature}
          requiredTier={paywall.tier}
          onClose={() => setPaywall(null)}
        />
      )}
    </div>
  );
}
