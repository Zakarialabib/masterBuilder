import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useHealth, useModules, useConfig } from "@/hooks";
import { ipc } from "@/bindings/internal";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EmptyState } from "@/components/ui/EmptyState";
import { Database, Blocks, Boxes, ArrowRight } from "lucide-react";

export function Dashboard() {
  const health = useHealth();
  const modules = useModules();
  const config = useConfig();
  const version = useQuery({ queryKey: ["version"], queryFn: () => ipc.version() });
  const navigate = useNavigate();
  const suite = config.query.data?.active_suite ?? "signage";
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");

  const filtered = useMemo(() => {
    const list = modules.data ?? [];
    if (filter === "active") return list.filter((m) => m.status === "active");
    if (filter === "inactive") return list.filter((m) => m.status !== "active");
    return list;
  }, [modules.data, filter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--text)]">Master</h1>
        <p className="text-[var(--text-muted)]">
          Portable Tauri + React core. Active suite:{" "}
          <span className="rounded bg-[var(--surface-2)] px-2 py-0.5 text-xs uppercase">{suite}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card title="DB" actions={health.data?.db ? <Dot ok /> : <Dot />} className="p-4">
          {health.data?.db ? "Online" : "Offline"}
        </Card>
        <Card title="Auth" actions={health.data?.auth ? <Dot ok /> : <Dot />} className="p-4">
          {health.data?.auth ? "Online" : "Offline"}
        </Card>
        <Card title="Modules" className="p-4">
          {String(modules.data?.length ?? 0)}
        </Card>
        <Card title="App version" className="p-4">
          {version.data?.app ?? "…"}
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[var(--text)]">Modules</h2>
        <SegmentedControl
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
          options={[
            { value: "all", label: "All" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Boxes className="h-8 w-8" />}
          title="No modules"
          description="Activate a module from the Modules page to get started."
          action={
            <button
              onClick={() => navigate("/modules")}
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white"
            >
              Open Modules
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {filtered.map((m) => (
            <Card
              key={m.id}
              title={m.name}
              subtitle={`v${m.version} · ${m.status}`}
              className="p-4"
              actions={<ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />}
            >
              <div className="text-sm text-[var(--text-muted)]">
                {m.capabilities.length} capabilities
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Quick to="/database" title="Database Studio" desc="Create & modify tables dynamically" icon={<Database className="h-5 w-5" />} nav={navigate} />
        <Quick to="/blocks" title="Block Editor" desc="Drag-and-drop page builder" icon={<Blocks className="h-5 w-5" />} nav={navigate} />
        <Quick to="/modules" title="Modules" desc="Inspect core + optional modules" icon={<Boxes className="h-5 w-5" />} nav={navigate} />
      </div>
    </div>
  );
}

function Dot({ ok }: { ok?: boolean }) {
  return (
    <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
  );
}

function Quick({
  to,
  title,
  desc,
  icon,
  nav,
}: {
  to: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
  nav: (p: string) => void;
}) {
  return (
    <button
      onClick={() => nav(to)}
      className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--accent)]"
    >
      <span className="text-[var(--text-muted)]">{icon}</span>
      <span>
        <span className="block font-medium text-[var(--text)]">{title}</span>
        <span className="mt-1 block text-sm text-[var(--text-muted)]">{desc}</span>
      </span>
    </button>
  );
}
