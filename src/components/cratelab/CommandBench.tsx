import { useState } from "react";
import type { CrateManifest, CrateCommand, CommandExecutionResult } from "./types";
import { Glass } from "@/components/ui/Glass";

interface CommandBenchProps {
  manifest: CrateManifest;
  mockMode: boolean;
  faultInjection: boolean;
  onCommandExecuted: (res: CommandExecutionResult) => void;
}

export function CommandBench({
  manifest,
  mockMode,
  faultInjection,
  onCommandExecuted,
}: CommandBenchProps) {
  const [selectedCommandId, setSelectedCommandId] = useState<string>(
    manifest.commands[0]?.id || ""
  );

  // Sync selectedCommandId when manifest changes (e.g. switching crates)
  const currentCommandExists = manifest.commands.some((c) => c.id === selectedCommandId);
  const activeCommandId = currentCommandExists ? selectedCommandId : manifest.commands[0]?.id || "";
  const [paramValues, setParamValues] = useState<Record<string, unknown>>(() => {
    const initial: Record<string, unknown> = {};
    manifest.commands[0]?.params.forEach((p) => {
      initial[p.name] = p.default ?? "";
    });
    return initial;
  });
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<CommandExecutionResult | null>(null);

  const command: CrateCommand | undefined = manifest.commands.find(
    (c) => c.id === activeCommandId
  );

  const handleCommandChange = (cmdId: string) => {
    setSelectedCommandId(cmdId);
    const target = manifest.commands.find((c) => c.id === cmdId);
    const nextParams: Record<string, unknown> = {};
    target?.params.forEach((p) => {
      nextParams[p.name] = p.default ?? "";
    });
    setParamValues(nextParams);
    setLastResult(null);
  };

  const handleParamChange = (name: string, value: unknown) => {
    setParamValues((prev) => ({ ...prev, [name]: value }));
  };

  const executeCommand = async () => {
    if (!command) return;
    setRunning(true);
    const start = performance.now();

    // Simulate async I/O delay
    const latency = Math.floor(Math.random() * 80) + 40;
    await new Promise((resolve) => setTimeout(resolve, latency));

    const totalLatency = Math.round(performance.now() - start);

    // Chaos fault injection simulation
    const simulateError = faultInjection && Math.random() < 0.25;

    let res: CommandExecutionResult;
    if (simulateError) {
      const errorTypes = [
        "UniversalError::Timeout(3000ms)",
        "UniversalError::AuthFailed('Digest Nonce expired')",
        "UniversalError::BudgetExhausted('Stream budget max 16 exceeded')",
        "UniversalError::QuirkConflict('Samsung Q60 standby requires WoL ladder first')",
      ];
      const errorMsg = errorTypes[Math.floor(Math.random() * errorTypes.length)];
      res = {
        id: `exec-${Date.now()}`,
        commandId: command.id,
        crateId: manifest.id,
        timestamp: new Date().toLocaleTimeString(),
        latencyMs: totalLatency,
        success: false,
        payload: null,
        error: errorMsg,
        confidence: "Refused",
      };
    } else {
      res = {
        id: `exec-${Date.now()}`,
        commandId: command.id,
        crateId: manifest.id,
        timestamp: new Date().toLocaleTimeString(),
        latencyMs: totalLatency,
        success: true,
        payload: {
          status: "ExecutedOK",
          command: command.id,
          crate_facade: manifest.facade,
          mock: mockMode,
          input_params: paramValues,
          simulated_hardware_feedback: {
            ack: true,
            power_state: "On",
            frame_buffer_ready: true,
            stream_fps: 30,
          },
        },
        confidence: mockMode ? "Inferred" : "High",
      };
    }

    setLastResult(res);
    onCommandExecuted(res);
    setRunning(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Command List Sidebar */}
      <Glass className="lg:col-span-4 p-4 border border-white/10 dark:border-white/5 rounded-2xl flex flex-col gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1">
          Available Facade Commands ({manifest.commands.length})
        </div>
        <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[500px] pr-1">
          {manifest.commands.map((cmd) => {
            const active = cmd.id === activeCommandId;
            return (
              <button
                key={cmd.id}
                onClick={() => handleCommandChange(cmd.id)}
                className={`text-left p-3 rounded-xl border transition-all ${
                  active
                    ? "bg-primary/10 border-primary/40 text-foreground"
                    : "border-transparent hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{cmd.label}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                    {cmd.category}
                  </span>
                </div>
                <div className="text-xs font-mono text-muted-foreground/80 mt-1 truncate">
                  {cmd.id}()
                </div>
              </button>
            );
          })}
        </div>
      </Glass>

      {/* Dynamic Parameters & Execution Bench */}
      <Glass className="lg:col-span-8 p-6 border border-white/10 dark:border-white/5 rounded-2xl flex flex-col gap-5">
        {command ? (
          <>
            <div className="flex items-start justify-between border-b border-white/10 dark:border-white/5 pb-4">
              <div>
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                  {command.label}
                  {command.idempotent && (
                    <span className="text-[10px] font-mono uppercase bg-emerald-500/15 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      Idempotent
                    </span>
                  )}
                </h3>
                <p className="text-xs font-mono text-muted-foreground mt-0.5">
                  {manifest.facade}::execute(CommandId::{command.id}) • Timeout {command.timeout_ms}ms
                </p>
              </div>

              <button
                onClick={executeCommand}
                disabled={running}
                className="px-5 py-2.5 rounded-xl font-medium text-xs tracking-wide bg-primary text-primary-foreground hover:opacity-90 active:scale-95 transition-all shadow-md disabled:opacity-50 flex items-center gap-2"
              >
                {running ? (
                  <>
                    <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Executing...
                  </>
                ) : (
                  <>▶ Run Command</>
                )}
              </button>
            </div>

            {/* Parameter Fields */}
            <div className="space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Command Arguments Schema
              </div>

              {command.params.length === 0 ? (
                <div className="text-xs text-muted-foreground italic py-2">
                  No parameters required for this command.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {command.params.map((param) => (
                    <div key={param.name} className="flex flex-col gap-1.5">
                      <label className="text-xs font-medium text-foreground flex items-center justify-between">
                        <span>{param.label}</span>
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {param.name} ({param.type})
                        </span>
                      </label>

                      {param.type === "select" ? (
                        <select
                          value={String(paramValues[param.name] ?? "")}
                          onChange={(e) => handleParamChange(param.name, e.target.value)}
                          className="bg-muted/40 border border-white/10 dark:border-white/5 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                        >
                          {param.options?.map((opt) => (
                            <option key={opt} value={opt} className="bg-popover text-popover-foreground">
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : param.type === "boolean" ? (
                        <label className="flex items-center gap-2 cursor-pointer pt-2">
                          <input
                            type="checkbox"
                            checked={Boolean(paramValues[param.name])}
                            onChange={(e) => handleParamChange(param.name, e.target.checked)}
                            className="rounded border-white/10 dark:border-white/5 text-primary focus:ring-0"
                          />
                          <span className="text-xs text-muted-foreground">Enabled</span>
                        </label>
                      ) : (
                        <input
                          type={param.type === "number" ? "number" : "text"}
                          value={String(paramValues[param.name] ?? "")}
                          onChange={(e) =>
                            handleParamChange(
                              param.name,
                              param.type === "number" ? Number(e.target.value) : e.target.value
                            )
                          }
                          className="bg-muted/40 border border-white/10 dark:border-white/5 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Execution Result Box */}
            <div className="mt-2 pt-4 border-t border-white/10 dark:border-white/5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Response & Dispatch Telemetry
                </span>
                {lastResult && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-muted-foreground">
                      Latency: <strong className="text-foreground">{lastResult.latencyMs}ms</strong>
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        lastResult.success
                          ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                      }`}
                    >
                      {lastResult.success ? "200 OK" : "ERROR"}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-black/40 border border-white/10 dark:border-white/5 rounded-xl p-4 font-mono text-xs overflow-x-auto min-h-[140px]">
                {lastResult ? (
                  lastResult.success ? (
                    <pre className="text-emerald-400 leading-relaxed">
                      {JSON.stringify(lastResult.payload, null, 2)}
                    </pre>
                  ) : (
                    <pre className="text-rose-400 leading-relaxed">
                      {`UniversalError:\n  Code: ExecutionFailed\n  Message: ${lastResult.error}\n  Remedy: Quirk recovery ladder engaged`}
                    </pre>
                  )
                ) : (
                  <div className="text-muted-foreground/60 italic text-center pt-8">
                    Execute a command above to inspect typed JSON response and observation confidence.
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="text-sm text-muted-foreground">No command selected.</div>
        )}
      </Glass>
    </div>
  );
}
