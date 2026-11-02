import { useState } from "react";
import type { CrateManifest } from "./types";
import { Glass } from "@/components/ui/Glass";

interface EventStreamProps {
  crates: CrateManifest[];
}

interface LoggedEvent {
  id: string;
  timestamp: string;
  crateId: string;
  eventName: string;
  direction: "publishes" | "subscribes";
  payload: Record<string, unknown>;
  synthetic?: boolean;
}

export function EventStream({ crates }: EventStreamProps) {
  const [events, setEvents] = useState<LoggedEvent[]>([
    {
      id: "ev-1",
      timestamp: "12:04:10",
      crateId: "tv",
      eventName: "tv:discovered",
      direction: "publishes",
      payload: { ip: "192.168.1.50", vendor: "samsung", model: "Q60T" },
    },
    {
      id: "ev-2",
      timestamp: "12:04:12",
      crateId: "cctv",
      eventName: "camera:motion",
      direction: "publishes",
      payload: { camera_id: "cam-lobby-01", zone_id: "doorway", confidence: 0.92 },
    },
    {
      id: "ev-3",
      timestamp: "12:04:13",
      crateId: "mediamaster",
      eventName: "audio:duck_engaged",
      direction: "publishes",
      payload: { zone: "zone-lobby", target_gain: 0.12 },
    },
  ]);

  const [selectedCrateId, setSelectedCrateId] = useState<string>("all");

  const injectSyntheticEvent = (crateId: string, eventName: string, sample: Record<string, unknown>) => {
    const newEv: LoggedEvent = {
      id: `ev-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      crateId,
      eventName,
      direction: "publishes",
      payload: sample,
      synthetic: true,
    };
    setEvents((prev) => [newEv, ...prev]);
  };

  const filtered = selectedCrateId === "all"
    ? events
    : events.filter((e) => e.crateId === selectedCrateId);

  return (
    <Glass className="p-6 border border-white/10 dark:border-white/5 rounded-2xl flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 dark:border-white/5 pb-4">
        <div>
          <h3 className="text-lg font-bold text-foreground">
            Universal Event Bus & Synthetic Injector
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time multi-crate event telemetry. Inject synthetic events to verify downstream event handlers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedCrateId}
            onChange={(e) => setSelectedCrateId(e.target.value)}
            className="bg-muted/40 border border-white/10 dark:border-white/5 rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">Filter: All Crates</option>
            <option value="tv">tv-rs only</option>
            <option value="cctv">cctv-rs only</option>
            <option value="mediamaster">mediamaster-rs only</option>
          </select>

          <button
            onClick={() => setEvents([])}
            className="px-3 py-1.5 rounded-lg border border-white/10 text-xs text-muted-foreground hover:text-foreground"
          >
            Clear Stream
          </button>
        </div>
      </div>

      {/* Synthetic Injection Toolbar */}
      <div className="flex flex-wrap items-center gap-2 p-3 bg-muted/20 border border-white/5 rounded-xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-1">
          Synthetic Injection:
        </span>
        {crates.flatMap((crate) =>
          crate.events.map((ev) => (
            <button
              key={`${crate.id}-${ev.name}`}
              onClick={() => injectSyntheticEvent(crate.id, ev.name, ev.sample_payload)}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-muted/60 hover:bg-primary/20 hover:text-primary text-muted-foreground border border-white/5 transition-all"
            >
              + {ev.name}
            </button>
          ))
        )}
      </div>

      {/* Event Stream Log */}
      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
        {filtered.map((ev) => (
          <div
            key={ev.id}
            className="p-3.5 rounded-xl bg-black/30 border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-2 font-mono text-xs"
          >
            <div className="flex items-center gap-3">
              <span className="text-[10px] text-muted-foreground">{ev.timestamp}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-primary/10 text-primary border border-primary/20">
                {ev.crateId}-rs
              </span>
              <span className="font-semibold text-foreground">{ev.eventName}</span>
              {ev.synthetic && (
                <span className="px-1.5 py-0.2 rounded text-[9px] bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  Synthetic
                </span>
              )}
            </div>

            <div className="text-[11px] text-muted-foreground/90 truncate max-w-md">
              {JSON.stringify(ev.payload)}
            </div>
          </div>
        ))}
      </div>
    </Glass>
  );
}
