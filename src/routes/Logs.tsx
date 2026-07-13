import { useLogs } from "@/hooks";

export function Logs() {
  const { data, isLoading } = useLogs();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Logs</h1>
        <span className="text-sm text-neutral-400">live ring buffer (max 1000)</span>
      </div>
      {isLoading && <p className="text-neutral-400">Loading…</p>}
      <div className="rounded-lg border border-neutral-800 bg-black/40 p-3 font-mono text-xs">
        {data?.map((l, i) => (
          <div key={i} className="flex gap-2">
            <span className="text-neutral-600">{l.ts}</span>
            <span
              className={
                l.level === "ERROR"
                  ? "text-red-400"
                  : l.level === "WARN"
                  ? "text-amber-400"
                  : "text-emerald-400"
              }
            >
              {l.level}
            </span>
            <span className="text-neutral-500">{l.target}</span>
            <span className="text-neutral-200">{l.message}</span>
          </div>
        ))}
        {data?.length === 0 && (
          <span className="text-neutral-600">No log entries yet.</span>
        )}
      </div>
    </div>
  );
}
