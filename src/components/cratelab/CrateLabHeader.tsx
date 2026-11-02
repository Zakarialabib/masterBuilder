import type { CrateManifest } from "./types";
import { Glass } from "@/components/ui/Glass";

interface CrateLabHeaderProps {
  crates: CrateManifest[];
  selectedCrateId: string;
  onSelectCrate: (id: string) => void;
  mockMode: boolean;
  onToggleMockMode: (val: boolean) => void;
  faultInjection: boolean;
  onToggleFaultInjection: (val: boolean) => void;
}

export function CrateLabHeader({
  crates,
  selectedCrateId,
  onSelectCrate,
  mockMode,
  onToggleMockMode,
  faultInjection,
  onToggleFaultInjection,
}: CrateLabHeaderProps) {
  const current = crates.find((c) => c.id === selectedCrateId);

  return (
    <Glass className="p-5 mb-6 border border-white/10 dark:border-white/5 rounded-2xl shadow-xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 text-xs font-mono font-semibold tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-md">
              CRATE LAB V1
            </span>
            <span className="text-xs text-muted-foreground font-mono">
              #![forbid(unsafe_code)] • Universal Facade Engine
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mt-1.5">
            Crate Testing & Orchestration Bench
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {current?.description || "Select a crate ecosystem to inspect commands, limits, and capabilities."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Crate Selector */}
          <div className="flex items-center bg-muted/40 p-1 rounded-xl border border-white/5">
            {crates.map((crate) => {
              const active = crate.id === selectedCrateId;
              return (
                <button
                  key={crate.id}
                  onClick={() => onSelectCrate(crate.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  {crate.id}-rs
                </button>
              );
            })}
          </div>

          {/* Mock Mode Toggle */}
          <button
            onClick={() => onToggleMockMode(!mockMode)}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-xl border transition-all ${
              mockMode
                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                : "bg-amber-500/10 border-amber-500/30 text-amber-400"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${mockMode ? "bg-blue-400 animate-pulse" : "bg-amber-400"}`} />
            {mockMode ? "Mock Simulator Active" : "Live Hardware Probe"}
          </button>

          {/* Fault Injection Toggle */}
          <button
            onClick={() => onToggleFaultInjection(!faultInjection)}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-xl border transition-all ${
              faultInjection
                ? "bg-rose-500/20 border-rose-500/40 text-rose-300 font-semibold"
                : "bg-muted/40 border-white/5 text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${faultInjection ? "bg-rose-500" : "bg-muted-foreground/40"}`} />
            Chaos Injection: {faultInjection ? "ON (20% Fail)" : "OFF"}
          </button>
        </div>
      </div>
    </Glass>
  );
}
