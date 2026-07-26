import { motion } from "framer-motion";
import { ShieldCheck, ShieldAlert, Lock, Wrench, Pencil } from "lucide-react";
import type { Capability, ModuleClassification, ModuleHealth, ModuleInfo } from "@/bindings/internal";
import { statusToBadge } from "@/lib/moduleHealthBadge";

const statusColor: Record<string, string> = {
  active: "bg-emerald-500",
  registered: "bg-neutral-500",
  starting: "bg-amber-500",
  stopping: "bg-amber-500",
  stopped: "bg-neutral-700",
  failed: "bg-red-500",
};

const classificationLabel: Record<ModuleClassification, string> = {
  infrastructure: "Infrastructure",
  optional: "Optional",
  app: "App",
};

export interface ModuleCardProps {
  module: ModuleInfo;
  /** required tier for the module, if gated. */
  tier?: "pro" | "enterprise";
  /** Runtime health for this module (from ipc.moduleHealth), if known. */
  health?: ModuleHealth;
  onChoose: () => void;
  onRestart: () => void;
  onStop: () => void;
  /** Open the module detail page (tables / events / config). Optional. */
  onDetails?: () => void;
  /** Builder-only: provision the module's runtime (DB tables / events). Optional. */
  onScaffold?: () => void;
  /** Open the module manifest editor (builder). Optional. */
  onEdit?: () => void;
}

/**
 * Presentational module card. Glassmorphism surface, capability + signature
 * badges, and a status pill. Pure (no data fetching) so it is unit-testable.
 */
export function ModuleCard({ module: m, tier, health, onChoose, onRestart, onStop, onDetails, onScaffold, onEdit }: ModuleCardProps) {
  const isActive = m.status === "active";
  const isFailed = m.status === "failed";
  const healthBadge = health ? statusToBadge(health) : null;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -4 }}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-xl shadow-black/30 backdrop-blur-xl"
    >
      {/* sheen */}
      <div className="pointer-events-none absolute -inset-px rounded-2xl bg-gradient-to-br from-white/10 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-semibold text-neutral-50">
            {m.name}
            {tier && (
              <span className="flex items-center gap-0.5 rounded bg-amber-500/20 px-1 text-[10px] uppercase text-amber-300">
                <Lock className="h-3 w-3" /> {tier}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-neutral-500">
            {m.id} · v{m.version}
          </div>
        </div>
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusColor[m.status] ?? "bg-neutral-500"}`}
          title={m.status}
        />
      </div>

      {/* signature + capabilities */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px]">
        <span
          className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
            m.signed
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-neutral-700/70 text-neutral-400"
          }`}
          title="Ed25519 manifest signature"
        >
          {m.signed ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
          {m.signed ? "signed" : "unsigned"}
        </span>
        {m.capabilities.map((c: Capability) => (
          <span
            key={c}
            className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300"
            title={`capability: ${c}`}
          >
            {c}
          </span>
        ))}
      </div>

      {/* plugin-platform metadata: health, suites, architecture */}
      {(healthBadge || (m.suites?.length ?? 0) > 0 || (m.architecture && m.architecture !== "embedded")) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
          {healthBadge && (
            <span
              className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${healthBadge.pillClass}`}
              title={healthBadge.title}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${healthBadge.dotClass}`} />
              {healthBadge.label}
            </span>
          )}
          {m.suites?.map((s) => (
            <span
              key={s}
              className="rounded bg-neutral-700/70 px-1.5 py-0.5 text-neutral-300"
              title={`suite: ${s}`}
            >
              {s}
            </span>
          ))}
          {m.architecture && m.architecture !== "embedded" && (
            <span
              className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-300"
              title={`architecture: ${m.architecture}`}
            >
              {m.architecture}
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        <span className="rounded bg-neutral-800/80 px-2 py-0.5 text-xs uppercase tracking-wide text-neutral-400">
          {classificationLabel[m.classification] ?? m.classification}
        </span>
        <div className="flex items-center gap-2">
          {onEdit && (
            <button
              onClick={onEdit}
              title="Edit manifest"
              className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs font-medium text-neutral-200 transition hover:bg-white/10"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
          {onDetails && (
            <button
              onClick={onDetails}
              className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs font-medium text-neutral-200 transition hover:bg-white/10"
            >
              Details
            </button>
          )}
          {onScaffold && !isActive && (
            <button
              onClick={onScaffold}
              className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs font-medium text-neutral-200 transition hover:bg-white/10"
            >
              <Wrench className="h-3 w-3" /> Scaffold
            </button>
          )}
          {isFailed && (
            <span className="text-xs text-red-400">quarantined</span>
          )}
          {isActive ? (
            <div className="flex items-center gap-1">
              <button
                onClick={onRestart}
                className="rounded-md bg-amber-600/90 px-2 py-1 text-xs font-medium text-white transition hover:bg-amber-500"
              >
                Restart
              </button>
              <button
                onClick={onStop}
                className="rounded-md bg-rose-600/90 px-2 py-1 text-xs font-medium text-white transition hover:bg-rose-500"
              >
                Stop
              </button>
            </div>
          ) : (
            <button
              onClick={onChoose}
              disabled={isFailed}
              className="flex items-center gap-1 rounded-md bg-violet-600 px-2 py-1 text-xs font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Choose
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
