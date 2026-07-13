import { useQuery } from "@tanstack/react-query";
import { useHealth, useModules, useConfig } from "@/hooks";
import { ipc } from "@/bindings/internal";
import { useNavigate } from "react-router-dom";

export function Dashboard() {
  const health = useHealth();
  const modules = useModules();
  const config = useConfig();
  const version = useQuery({ queryKey: ["version"], queryFn: () => ipc.version() });
  const navigate = useNavigate();
  const suite = config.query.data?.active_suite ?? "signage";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Master</h1>
        <p className="text-neutral-400">
          Portable Tauri + React core. Active suite:{" "}
          <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs uppercase">
            {suite}
          </span>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card label="DB" ok={health.data?.db} />
        <Card label="Auth" ok={health.data?.auth} />
        <Card label="Modules" value={String(modules.data?.length ?? 0)} />
        <Card label="App version" value={version.data?.app ?? "…"} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Quick to="/database" title="Database Studio" desc="Create & modify tables dynamically" nav={navigate} />
        <Quick to="/blocks" title="Block Editor" desc="Drag-and-drop page builder" nav={navigate} />
        <Quick to="/modules" title="Modules" desc="Inspect core + optional modules" nav={navigate} />
      </div>
    </div>
  );
}

function Card({ label, ok, value }: { label: string; ok?: boolean; value?: string }) {
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-neutral-400">{label}</span>
        {ok !== undefined && (
          <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
        )}
      </div>
      <div className="mt-2 text-xl font-semibold">{value ?? (ok ? "OK" : "—")}</div>
    </div>
  );
}

function Quick({
  to,
  title,
  desc,
  nav,
}: {
  to: string;
  title: string;
  desc: string;
  nav: (p: string) => void;
}) {
  return (
    <button
      onClick={() => nav(to)}
      className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 text-left hover:border-neutral-600"
    >
      <div className="font-medium">{title}</div>
      <div className="mt-1 text-sm text-neutral-400">{desc}</div>
    </button>
  );
}
