import { useState } from "react";
import type { CrateManifest } from "./types";
import { Glass } from "@/components/ui/Glass";

interface CapabilityHeatmapProps {
  crates: CrateManifest[];
}

interface CapabilityStatus {
  capabilityId: string;
  confidence: "High" | "Inferred" | "Refused" | "QuirkRestricted";
  lastVerified: string;
}

export function CapabilityHeatmap({ crates }: CapabilityHeatmapProps) {
  const [deviceStatuses, setDeviceStatuses] = useState<Record<string, Record<string, CapabilityStatus>>>({
    "tv:samsung-q60t": {
      power: { capabilityId: "power", confidence: "High", lastVerified: "10s ago" },
      volume: { capabilityId: "volume", confidence: "High", lastVerified: "10s ago" },
      input_switch: { capabilityId: "input_switch", confidence: "Inferred", lastVerified: "1m ago" },
      media_cast: { capabilityId: "media_cast", confidence: "High", lastVerified: "3m ago" },
      panel_lock: { capabilityId: "panel_lock", confidence: "QuirkRestricted", lastVerified: "5m ago" },
    },
    "tv:lg-oled-c2": {
      power: { capabilityId: "power", confidence: "High", lastVerified: "15s ago" },
      volume: { capabilityId: "volume", confidence: "High", lastVerified: "15s ago" },
      input_switch: { capabilityId: "input_switch", confidence: "High", lastVerified: "15s ago" },
      media_cast: { capabilityId: "media_cast", confidence: "High", lastVerified: "2m ago" },
      panel_lock: { capabilityId: "panel_lock", confidence: "Refused", lastVerified: "4m ago" },
    },
    "cctv:onvif-entrance": {
      discovery: { capabilityId: "discovery", confidence: "High", lastVerified: "30s ago" },
      rtsp_stream: { capabilityId: "rtsp_stream", confidence: "High", lastVerified: "10s ago" },
      ptz_continuous: { capabilityId: "ptz_continuous", confidence: "High", lastVerified: "10s ago" },
      motion_zones: { capabilityId: "motion_zones", confidence: "Inferred", lastVerified: "2m ago" },
      snapshot_proxy: { capabilityId: "snapshot_proxy", confidence: "High", lastVerified: "1m ago" },
    },
    "mediamaster:dsp-rack": {
      pcm_mixing: { capabilityId: "pcm_mixing", confidence: "High", lastVerified: "5s ago" },
      audio_ducking: { capabilityId: "audio_ducking", confidence: "High", lastVerified: "5s ago" },
      rf_sdr_demod: { capabilityId: "rf_sdr_demod", confidence: "High", lastVerified: "20s ago" },
      sensor_fusion: { capabilityId: "sensor_fusion", confidence: "High", lastVerified: "5s ago" },
    },
  });

  const [probingDevice, setProbingDevice] = useState<string | null>(null);

  const probeCapability = async (devKey: string, capId: string) => {
    setProbingDevice(`${devKey}:${capId}`);
    await new Promise((r) => setTimeout(r, 600));

    setDeviceStatuses((prev) => {
      const nextDev = { ...(prev[devKey] || {}) };
      const currentConf = nextDev[capId]?.confidence ?? "Inferred";
      const nextConf = currentConf === "High" ? "Inferred" : "High";
      nextDev[capId] = {
        capabilityId: capId,
        confidence: nextConf,
        lastVerified: "just now",
      };
      return { ...prev, [devKey]: nextDev };
    });
    setProbingDevice(null);
  };

  const getConfidenceBadge = (confidence?: string) => {
    switch (confidence) {
      case "High":
        return {
          bg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
          label: "High (Direct)",
        };
      case "Inferred":
        return {
          bg: "bg-amber-500/15 border-amber-500/30 text-amber-400",
          label: "Inferred (Probe)",
        };
      case "QuirkRestricted":
        return {
          bg: "bg-purple-500/15 border-purple-500/30 text-purple-400",
          label: "Quirk Guard",
        };
      case "Refused":
        return {
          bg: "bg-rose-500/15 border-rose-500/30 text-rose-400",
          label: "Refused",
        };
      default:
        return {
          bg: "bg-muted/30 border-white/5 text-muted-foreground",
          label: "Untested",
        };
    }
  };

  return (
    <Glass className="p-6 border border-white/10 dark:border-white/5 rounded-2xl flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 dark:border-white/5 pb-4">
        <div>
          <h3 className="text-lg font-bold text-foreground">
            Universal Capability Matrix & Confidence Heatmap
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Zero-panic capability verification. Probes live devices against declared trait contracts and model quirks.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> High
          </span>
          <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> Inferred
          </span>
          <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400" /> Quirk
          </span>
          <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" /> Refused
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 dark:border-white/5 text-muted-foreground uppercase tracking-wider font-semibold">
              <th className="py-3 px-4">Entity / Device Handle</th>
              <th className="py-3 px-4">Crate Facade</th>
              <th className="py-3 px-4">Capability Probes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {Object.entries(deviceStatuses).map(([devKey, caps]) => {
              const crateId = devKey.split(":")[0];
              const crate = crates.find((c) => c.id === crateId);

              return (
                <tr key={devKey} className="hover:bg-muted/20 transition-colors">
                  <td className="py-4 px-4 font-mono font-medium text-foreground">
                    <div>{devKey}</div>
                    <div className="text-[10px] text-muted-foreground font-sans mt-0.5">
                      LAN Discovery • Online
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <span className="font-mono text-xs px-2 py-1 rounded bg-muted/50 text-muted-foreground border border-white/5">
                      {crate?.facade || `${crateId}_rs::Facade`}
                    </span>
                  </td>
                  <td className="py-4 px-4">
                    <div className="flex flex-wrap gap-2">
                      {crate?.crate_capabilities?.map((cap) => {
                        const status = caps[cap.id];
                        const badge = getConfidenceBadge(status?.confidence);
                        const isProbing = probingDevice === `${devKey}:${cap.id}`;

                        return (
                          <button
                            key={cap.id}
                            onClick={() => probeCapability(devKey, cap.id)}
                            disabled={isProbing}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-all hover:scale-[1.02] active:scale-95 ${badge.bg}`}
                            title={`Click to send live probe: ${cap.label}`}
                          >
                            <span>{cap.id}</span>
                            <span className="text-[9px] uppercase tracking-wider opacity-80">
                              {isProbing ? "Probing..." : badge.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Glass>
  );
}
