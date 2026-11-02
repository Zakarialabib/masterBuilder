import { useState } from "react";
import { CrateLabHeader } from "@/components/cratelab/CrateLabHeader";
import { CommandBench } from "@/components/cratelab/CommandBench";
import { CapabilityHeatmap } from "@/components/cratelab/CapabilityHeatmap";
import { LimitFuzzer } from "@/components/cratelab/LimitFuzzer";
import { ScenarioComposer } from "@/components/cratelab/ScenarioComposer";
import { EventStream } from "@/components/cratelab/EventStream";
import type { CrateManifest, CommandExecutionResult, Scenario } from "@/components/cratelab/types";
import tvManifest from "@/../module-manifests/tv.json";
import cctvManifest from "@/../module-manifests/cctv.json";
import mediamasterManifest from "@/../module-manifests/mediamaster.json";

const CRATES: CrateManifest[] = [
  tvManifest as unknown as CrateManifest,
  cctvManifest as unknown as CrateManifest,
  mediamasterManifest as unknown as CrateManifest,
];

type LabTab = "bench" | "capabilities" | "limits" | "scenarios" | "events";

export function CrateLab() {
  const [selectedCrateId, setSelectedCrateId] = useState<string>("tv");
  const [mockMode, setMockMode] = useState<boolean>(true);
  const [faultInjection, setFaultInjection] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<LabTab>("bench");
  const [recentExecutions, setRecentExecutions] = useState<CommandExecutionResult[]>([]);

  const currentManifest = CRATES.find((c) => c.id === selectedCrateId) || CRATES[0];

  const handleCommandExecuted = (res: CommandExecutionResult) => {
    setRecentExecutions((prev) => [res, ...prev.slice(0, 19)]);
  };

  const handleExecuteScenario = (_scen: Scenario) => {
    // Pipeline runner feedback
  };

  return (
    <div className="space-y-6">
      <CrateLabHeader
        crates={CRATES}
        selectedCrateId={selectedCrateId}
        onSelectCrate={setSelectedCrateId}
        mockMode={mockMode}
        onToggleMockMode={setMockMode}
        faultInjection={faultInjection}
        onToggleFaultInjection={setFaultInjection}
      />

      {/* Lab Surface Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 dark:border-white/5 pb-3">
        <button
          onClick={() => setActiveTab("bench")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
            activeTab === "bench"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          Dynamic Command Bench
        </button>

        <button
          onClick={() => setActiveTab("capabilities")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
            activeTab === "capabilities"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          Capability Matrix & Confidence Heatmap
        </button>

        <button
          onClick={() => setActiveTab("limits")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
            activeTab === "limits"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          Limit & Stress Fuzzer
        </button>

        <button
          onClick={() => setActiveTab("scenarios")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
            activeTab === "scenarios"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          Scenario Choreographer
        </button>

        <button
          onClick={() => setActiveTab("events")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all ${
            activeTab === "events"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          Universal Event Stream
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === "bench" && (
        <CommandBench
          manifest={currentManifest}
          mockMode={mockMode}
          faultInjection={faultInjection}
          onCommandExecuted={handleCommandExecuted}
        />
      )}

      {activeTab === "capabilities" && <CapabilityHeatmap crates={CRATES} />}

      {activeTab === "limits" && <LimitFuzzer manifest={currentManifest} />}

      {activeTab === "scenarios" && (
        <ScenarioComposer onExecuteScenario={handleExecuteScenario} />
      )}

      {activeTab === "events" && <EventStream crates={CRATES} />}
    </div>
  );
}
export default CrateLab;
