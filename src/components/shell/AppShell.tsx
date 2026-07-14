import { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Boxes,
  Database,
  Table2,
  Blocks,
  ScrollText,
  Layers,
  Zap,
  Settings as Cog,
  LogOut,
  Sun,
  Moon,
  Menu,
  BookOpen,
} from "lucide-react";
import { useUi } from "@/stores";
import { useAuth, useHealth, useModules } from "@/hooks";
import { CommandPalette } from "./CommandPalette";
import { SetupWizard } from "@/components/modules/SetupWizard";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { KnowledgeDrawer } from "@/components/docs/KnowledgeDrawer";
import { ipc } from "@/bindings/internal";
import { useState, useEffect } from "react";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/modules", label: "Modules", icon: Boxes },
  { to: "/database", label: "Database", icon: Database },
  { to: "/crud", label: "Crud Builder", icon: Table2 },
  { to: "/models", label: "Model Builder", icon: Layers },
  { to: "/automation", label: "Automation", icon: Zap },
  { to: "/blocks", label: "Block Editor", icon: Blocks },
  { to: "/logs", label: "Logs", icon: ScrollText },
  { to: "/settings", label: "Settings", icon: Cog },
];

export function AppShell() {
  const { dark, sidebarCollapsed, toggleDark, toggleSidebar, firstRun, dismissFirstRun } = useUi();
  const { logout } = useAuth();
  const health = useHealth();
  const { data: modules, refetch } = useModules();
  const navigate = useNavigate();
  const [knowledge, setKnowledge] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "?") {
        e.preventDefault();
        setKnowledge((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-full">
      <aside
        className={`${
          sidebarCollapsed ? "w-16" : "w-60"
        } shrink-0 border-r border-neutral-800 bg-neutral-900/60 flex flex-col`}
      >
        <div className="flex items-center gap-2 p-4 font-semibold">
          <button onClick={toggleSidebar} className="text-neutral-400 hover:text-white">
            <Menu size={18} />
          </button>
          {!sidebarCollapsed && <span>Master</span>}
        </div>
        <nav className="flex-1 px-2 space-y-1">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${
                  isActive
                    ? "bg-neutral-800 text-white"
                    : "text-neutral-400 hover:bg-neutral-800/50 hover:text-white"
                }`
              }
            >
              <n.icon size={18} />
              {!sidebarCollapsed && <span>{n.label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-neutral-800 space-y-1">
          <button
            onClick={toggleDark}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-neutral-400 hover:bg-neutral-800/50 hover:text-white"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            {!sidebarCollapsed && <span>Theme</span>}
          </button>
          <button
            onClick={() => logout.mutate()}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-neutral-400 hover:bg-neutral-800/50 hover:text-white"
          >
            <LogOut size={18} />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>
      <main className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-neutral-800 px-5 py-3">
          <CommandPalette />
          <div className="flex items-center gap-3 text-xs">
            <HealthDot ok={health.data?.db} label="DB" />
            <HealthDot ok={health.data?.auth} label="Auth" />
            <span className="text-neutral-400">
              {modules?.length ?? 0} modules
            </span>
            <ThemeSwitcher />
            <button
              onClick={() => setKnowledge(true)}
              className="rounded-md bg-neutral-800 px-2 py-1 text-neutral-300 hover:bg-neutral-700"
              title="Knowledge (⌘?)"
            >
              <BookOpen className="h-4 w-4" />
            </button>
            <button
              onClick={() => navigate("/settings")}
              className="rounded-md bg-neutral-800 px-3 py-1 hover:bg-neutral-700"
            >
              Account
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-auto p-5">{/* routed content */}</div>
      </main>

      {firstRun && (
        <SetupWizard
          modules={modules ?? []}
          onClose={dismissFirstRun}
          onActivate={(id) => {
            ipc
              .moduleStart(id)
              .then(() => refetch())
              .catch(() => {});
          }}
        />
      )}

      <KnowledgeDrawer open={knowledge} onClose={() => setKnowledge(false)} />
    </div>
  );
}

function HealthDot({ ok, label }: { ok?: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span
        className={`h-2 w-2 rounded-full ${
          ok ? "bg-emerald-500" : "bg-neutral-600"
        }`}
      />
      {label}
    </span>
  );
}

export function AppShellContent({ children }: { children: ReactNode }) {
  return <div className="flex-1 overflow-auto p-5">{children}</div>;
}
