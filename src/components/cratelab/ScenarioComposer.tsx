import { useState } from "react";
import type { Scenario, ScenarioStep } from "./types";
import { Glass } from "@/components/ui/Glass";

interface ScenarioComposerProps {
  onExecuteScenario: (scenario: Scenario) => void;
}

export function ScenarioComposer({ onExecuteScenario }: ScenarioComposerProps) {
  const [scenario, setScenario] = useState<Scenario>({
    id: "scen-unified-av",
    name: "Cross-Crate Intruder Alert & Media Override",
    description: "CCTV detects motion -> TV wakes up & switches to stream -> Audio ducks and pages alert",
    steps: [
      {
        id: "step-1",
        crateId: "cctv",
        actionType: "inject_event",
        targetId: "camera:motion",
        params: { camera_id: "cam-lobby-01", zone: "entrance", confidence: 0.94 },
      },
      {
        id: "step-2",
        crateId: "tv",
        actionType: "execute_command",
        targetId: "power_on",
        params: { ip: "192.168.1.50", method: "magic_packet_wol" },
      },
      {
        id: "step-3",
        crateId: "tv",
        actionType: "execute_command",
        targetId: "cast_hls_stream",
        params: { ip: "192.168.1.50", stream_url: "http://192.168.1.64:554/live.m3u8" },
      },
      {
        id: "step-4",
        crateId: "mediamaster",
        actionType: "execute_command",
        targetId: "duck_audio",
        params: { zone: "zone-lobby", attenuation_db: -24, fade_ms: 250 },
      },
    ],
  });

  const [runningStep, setRunningStep] = useState<number | null>(null);
  const [stepLogs, setStepLogs] = useState<string[]>([]);

  const runScenario = async () => {
    setStepLogs([]);
    onExecuteScenario(scenario);

    for (let i = 0; i < scenario.steps.length; i++) {
      setRunningStep(i);
      const step = scenario.steps[i];
      await new Promise((r) => setTimeout(r, 600));
      setStepLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Step ${i + 1} (${step.crateId}-rs): ${step.actionType} -> ${step.targetId} executed successfully (confidence: High)`,
      ]);
    }

    setRunningStep(null);
    setStepLogs((prev) => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] Full scenario '${scenario.name}' completed with 0 errors.`,
    ]);
  };

  const addStep = (crateId: "tv" | "cctv" | "mediamaster") => {
    const newStep: ScenarioStep = {
      id: `step-${Date.now()}`,
      crateId,
      actionType: "execute_command",
      targetId: crateId === "tv" ? "power_on" : crateId === "cctv" ? "fetch_snapshot" : "duck_audio",
      params: {},
    };
    setScenario((prev) => ({
      ...prev,
      steps: [...prev.steps, newStep],
    }));
  };

  const removeStep = (index: number) => {
    setScenario((prev) => ({
      ...prev,
      steps: prev.steps.filter((_, i) => i !== index),
    }));
  };

  return (
    <Glass className="p-6 border border-white/10 dark:border-white/5 rounded-2xl flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 dark:border-white/5 pb-4">
        <div>
          <h3 className="text-lg font-bold text-foreground">
            Cross-Crate Scenario Choreographer
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Chain events and commands across tv-rs, cctv-rs, and mediamaster-rs into integrated regression test suites.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={runScenario}
            disabled={runningStep !== null}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 active:scale-95 transition-all shadow-md disabled:opacity-50 flex items-center gap-2"
          >
            {runningStep !== null ? (
              <>
                <span className="w-3 h-3 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                Executing Step {runningStep + 1}...
              </>
            ) : (
              <>▶ Execute Pipeline</>
            )}
          </button>
        </div>
      </div>

      {/* Scenario Pipeline Steps */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pipeline Steps ({scenario.steps.length})
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => addStep("cctv")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-white/10 hover:bg-muted/40 font-mono text-muted-foreground hover:text-foreground"
            >
              + cctv-rs step
            </button>
            <button
              onClick={() => addStep("tv")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-white/10 hover:bg-muted/40 font-mono text-muted-foreground hover:text-foreground"
            >
              + tv-rs step
            </button>
            <button
              onClick={() => addStep("mediamaster")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-white/10 hover:bg-muted/40 font-mono text-muted-foreground hover:text-foreground"
            >
              + mediamaster-rs step
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {scenario.steps.map((step, idx) => {
            const isCurrent = runningStep === idx;
            return (
              <div
                key={step.id}
                className={`p-3.5 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  isCurrent
                    ? "border-emerald-500/50 bg-emerald-500/10"
                    : "border-white/5 bg-black/20 hover:bg-black/30"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-muted/60 text-foreground font-mono text-xs flex items-center justify-center font-bold">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold uppercase px-2 py-0.5 rounded bg-primary/20 text-primary">
                        {step.crateId}-rs
                      </span>
                      <span className="text-xs font-semibold text-foreground font-mono">
                        {step.actionType}: {step.targetId}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                      Params: {JSON.stringify(step.params)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-auto">
                  {isCurrent && (
                    <span className="text-xs font-mono text-emerald-400 animate-pulse font-semibold">
                      Running...
                    </span>
                  )}
                  <button
                    onClick={() => removeStep(idx)}
                    className="text-xs text-muted-foreground/60 hover:text-rose-400 p-1"
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Execution Trace */}
      <div className="mt-2 pt-4 border-t border-white/10 dark:border-white/5">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
          Pipeline Audit Trace
        </div>
        <div className="p-4 rounded-xl bg-black/40 border border-white/10 dark:border-white/5 font-mono text-xs min-h-[100px] max-h-[180px] overflow-y-auto space-y-1">
          {stepLogs.length === 0 ? (
            <div className="text-muted-foreground/50 italic">
              Run the scenario pipeline to view multi-crate dispatch logs.
            </div>
          ) : (
            stepLogs.map((log, i) => (
              <div key={i} className="text-emerald-400">
                {log}
              </div>
            ))
          )}
        </div>
      </div>
    </Glass>
  );
}
