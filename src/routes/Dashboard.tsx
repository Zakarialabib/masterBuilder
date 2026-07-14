import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useHealth, useModules, useConfig, useLogStats } from "@/hooks";
import { useTranslation } from "react-i18next";
import { ipc, type ModuleStatus } from "@/bindings/internal";
import { Link, useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  Database,
  Blocks,
  Boxes,
  ArrowRight,
  LayoutDashboard,
  Cpu,
  Layers,
  Zap,
  Table2,
  CheckCircle2,
  Rocket,
  Sparkles,
  Settings2,
  Store,
  AlertTriangle,
} from "lucide-react";

const SUITES = [
  {
    id: "crm",
    title: "CRM",
    description: "Contacts, deals, invoicing & campaigns",
    icon: Layers,
    accent: "text-sky-400",
    bg: "from-sky-500/10 to-sky-500/0",
  },
  {
    id: "signage",
    title: "Signage",
    description: "Displays, playlists & schedules",
    icon: Blocks,
    accent: "text-violet-400",
    bg: "from-violet-500/10 to-violet-500/0",
  },
  {
    id: "infrastructure",
    title: "Infrastructure",
    description: "Networking, sync, vault & drivers",
    icon: Cpu,
    accent: "text-emerald-400",
    bg: "from-emerald-500/10 to-emerald-500/0",
  },
  {
    id: "cross",
    title: "Cross-cutting",
    description: "Automations, events & analytics",
    icon: Zap,
    accent: "text-amber-400",
    bg: "from-amber-500/10 to-amber-500/0",
  },
];

const QUICK_LINKS = [
  {
    to: "/crud",
    title: "Crud Builder",
    desc: "Create & edit tables dynamically",
    icon: Database,
  },
  {
    to: "/models",
    title: "Model Builder",
    desc: "Define content types, generate everything",
    icon: Layers,
  },
  {
    to: "/automation",
    title: "Automation",
    desc: "Event-driven rules & webhooks",
    icon: Zap,
  },
  {
    to: "/catalog",
    title: "Catalog",
    desc: "Browse & install modules",
    icon: Store,
  },
  {
    to: "/modules",
    title: "Modules",
    desc: "Inspect core + optional modules",
    icon: Boxes,
  },
];

export function Dashboard() {
  const health = useHealth();
  const modules = useModules();
  const config = useConfig();
  const logStats = useLogStats();
  const { t } = useTranslation();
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

  const activeCount = (modules.data ?? []).filter((m) => m.status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back`}
        description={`A portable Tauri + React core. ${activeCount} module${activeCount === 1 ? "" : "s"} active right now.`}
        icon={<LayoutDashboard className="h-4 w-4" />}
        meta={
          <>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              Active suite
            </span>
            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-1 text-xs font-medium uppercase tracking-wide text-[var(--accent)]">
              {suite}
            </span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              v{version.data?.app ?? "…"}
            </span>
          </>
        }
        actions={
          <button
            onClick={() => navigate("/modules")}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Rocket className="h-4 w-4" /> Manage modules
          </button>
        }
      />

      {/* System health cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <HealthCard
          title="Database"
          value={health.data?.db ? "Online" : "Offline"}
          ok={!!health.data?.db}
          icon={<Database className="h-4 w-4" />}
        />
        <HealthCard
          title="Auth"
          value={health.data?.db ? "Online" : "Offline"}
          ok={!!health.data?.auth}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <HealthCard
          title="Modules"
          value={`${activeCount} / ${modules.data?.length ?? 0}`}
          ok={(modules.data?.length ?? 0) > 0}
          icon={<Boxes className="h-4 w-4" />}
        />
        <HealthCard
          title="App version"
          value={version.data?.app ?? "…"}
          ok
          icon={<Sparkles className="h-4 w-4" />}
        />
        <HealthCard
          title="Recent errors"
          value={
            logStats.isLoading
              ? "…"
              : `${logStats.data?.errors ?? 0} err · ${logStats.data?.warns ?? 0} warn`
          }
          ok={(logStats.data?.errors ?? 0) === 0}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </div>

      {/* Suites overview */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {t("dashboard.suites")}
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            {t("dashboard.pickWorkspace")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {SUITES.map((s) => (
            <button
              key={s.id}
              onClick={() => navigate("/modules")}
              className={`group relative overflow-hidden rounded-xl border border-[var(--border)] bg-gradient-to-br ${s.bg} bg-[var(--surface)] p-4 text-left transition hover:border-[var(--ring)]`}
            >
              <div className={`mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-2)] ${s.accent}`}>
                <s.icon className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-[var(--text)]">{s.title}</div>
              <div className="mt-0.5 text-xs text-[var(--text-muted)]">{s.description}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Modules section */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {t("dashboard.modules")}
          </h2>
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
          <Card padding="lg">
            <EmptyState
              icon={<Boxes className="h-8 w-8" />}
              title={
                modules.isLoading
                  ? "Loading modules…"
                  : (modules.data?.length ?? 0) === 0
                    ? "No modules discovered yet"
                    : `No ${filter} modules`
              }
              description={
                modules.isLoading
                  ? undefined
                  : (modules.data?.length ?? 0) === 0
                    ? "No modules discovered yet. Browse the catalog to install one."
                    : "Try a different filter to see more modules."
              }
              action={
                <div className="flex gap-2">
                  <button
                    onClick={() => modules.refetch()}
                    className="flex items-center gap-1 rounded-md bg-[var(--surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--ring)]"
                  >
                    <Settings2 className="h-4 w-4" /> Rescan
                  </button>
                  <button
                    onClick={() => navigate("/catalog")}
                    className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                  >
                    Browse Catalog
                  </button>
                </div>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {filtered.slice(0, 6).map((m) => (
              <Link key={m.id} to={`/modules/${m.id}`} className="group block">
                <Card
                  title={m.name}
                  subtitle={`v${m.version}`}
                  actions={<ModuleStatusPill status={m.status} />}
                  padding="md"
                  className="transition group-hover:border-[var(--ring)]"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">
                      {m.capabilities.length} capabilities
                    </span>
                    <span className="flex items-center gap-0.5 text-[var(--text-muted)] group-hover:text-[var(--text)]">
                      Open <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
            {filtered.length > 6 && (
              <Link
                to="/modules"
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--text-muted)] hover:border-[var(--ring)] hover:text-[var(--text)]"
              >
                +{filtered.length - 6} more — see all
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Quick links */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {t("dashboard.quickActions")}
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            {t("dashboard.jumpWorkspace")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {QUICK_LINKS.map((q) => (
            <button
              key={q.to}
              onClick={() => navigate(q.to)}
              className="group flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--ring)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <q.icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-[var(--text)]">{q.title}</span>
                <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                  {q.desc}
                </span>
              </span>
              <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function HealthCard({
  title,
  value,
  ok,
  icon,
}: {
  title: string;
  value: string;
  ok: boolean;
  icon: React.ReactNode;
}) {
  return (
    <Card padding="md" className="hover:border-[var(--ring)]">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          {title}
        </span>
        <span className="text-[var(--text-muted)]">{icon}</span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${
            ok ? "bg-emerald-500" : "bg-neutral-500"
          }`}
        />
        <span className="text-base font-semibold text-[var(--text)]">{value}</span>
      </div>
    </Card>
  );
}

function ModuleStatusPill({ status }: { status: ModuleStatus }) {
  const styles: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
    registered: "bg-sky-500/15 text-sky-400 ring-sky-500/30",
    starting: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
    stopping: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
    stopped: "bg-neutral-500/15 text-neutral-400 ring-neutral-500/30",
    failed: "bg-rose-500/15 text-rose-400 ring-rose-500/30",
    quarantined: "bg-fuchsia-500/15 text-fuchsia-400 ring-fuchsia-500/30",
  };
  const cls =
    styles[status] ?? "bg-neutral-500/15 text-neutral-400 ring-neutral-500/30";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${cls}`}
    >
      {status}
    </span>
  );
}
