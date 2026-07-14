import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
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
  CircleUser,
  Store,
  ShieldCheck,
  Users,
  CheckSquare,
  Monitor,
  ListMusic,
  Receipt,
  SlidersHorizontal,
  Palette,
} from "lucide-react";
import { useUi } from "@/stores";
import { useAuth, useHealth, useModules } from "@/hooks";
import { CommandPalette } from "./CommandPalette";
import { SetupWizard } from "@/components/modules/SetupWizard";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { KnowledgeDrawer } from "@/components/docs/KnowledgeDrawer";
import { ipc } from "@/bindings/internal";
import { useState, useEffect } from "react";

const nav: { to: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; end?: boolean; section: string }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, section: "Workspace" },
  { to: "/modules", label: "Modules", icon: Boxes, section: "Workspace" },
  { to: "/catalog", label: "Catalog", icon: Store, section: "Workspace" },
  { to: "/roles", label: "Roles", icon: ShieldCheck, section: "Workspace" },
  { to: "/database", label: "Database", icon: Database, section: "Data" },
  { to: "/crud", label: "Crud Builder", icon: Table2, section: "Data" },
  { to: "/config", label: "Configuration", icon: SlidersHorizontal, section: "Data" },
  { to: "/models", label: "Model Builder", icon: Layers, section: "Data" },
  { to: "/automation", label: "Automation", icon: Zap, section: "Build" },
  { to: "/blocks", label: "Block Editor", icon: Blocks, section: "Build" },
  { to: "/contacts", label: "Contacts", icon: Users, section: "Modules" },
  { to: "/tasks", label: "Tasks", icon: CheckSquare, section: "Modules" },
  { to: "/displays", label: "Displays", icon: Monitor, section: "Modules" },
  { to: "/playlists", label: "Playlists", icon: ListMusic, section: "Modules" },
  { to: "/invoices", label: "Invoices", icon: Receipt, section: "Modules" },
  { to: "/logs", label: "Logs", icon: ScrollText, section: "System" },
  { to: "/settings", label: "Settings", icon: Cog, section: "System" },
  { to: "/theming", label: "Theming", icon: Palette, section: "System" },
];

export function AppShell() {
  const { dark, sidebarCollapsed, toggleDark, toggleSidebar, firstRun, dismissFirstRun } = useUi();
  const { logout } = useAuth();
  const health = useHealth();
  const { data: modules, refetch } = useModules();
  const navigate = useNavigate();
  const location = useLocation();
  const [knowledge, setKnowledge] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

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

  const activeNav = nav.find((n) =>
    n.end ? location.pathname === n.to : location.pathname.startsWith(n.to),
  );

  return (
    <div className="flex h-full">
      <aside
        className={`${
          sidebarCollapsed ? "w-16" : "w-60"
        } shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex flex-col`}
      >
        <div className="flex items-center gap-2 p-4 font-semibold text-[var(--text)]">
          <button
            onClick={toggleSidebar}
            className="text-[var(--text-muted)] hover:text-[var(--text)]"
            title={sidebarCollapsed ? "Expand" : "Collapse"}
          >
            <Menu size={18} />
          </button>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ background: "var(--accent)" }}
              />
              <span>Master</span>
            </div>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
          {nav.map((n, i) => {
            const prev = nav[i - 1];
            const showHeader = !prev || prev.section !== n.section;
            return (
              <div key={n.to}>
                {showHeader && !sidebarCollapsed && (
                  <div className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {n.section}
                  </div>
                )}
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-[var(--accent-soft)] text-[var(--text)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                    }`
                  }
                >
                  <n.icon size={18} />
                  {!sidebarCollapsed && <span className="truncate">{n.label}</span>}
                </NavLink>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-[var(--border)] p-3 space-y-1">
          <button
            onClick={toggleDark}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            title={dark ? "Switch to light" : "Switch to dark"}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            {!sidebarCollapsed && <span>{dark ? "Light mode" : "Dark mode"}</span>}
          </button>
          <button
            onClick={() => logout.mutate()}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <LogOut size={18} />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0">
        {/* Top bar: cleanly grouped into [search | breadcrumb | actions] */}
        <header className="flex items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
          {/* Left: command palette */}
          <div className="flex items-center gap-2">
            <CommandPalette />
          </div>

          {/* Middle: current page title (derived from active route) */}
          <div className="hidden md:flex flex-1 items-center gap-2 px-3 text-sm text-[var(--text-muted)]">
            {activeNav && (
              <>
                <activeNav.icon size={14} className="text-[var(--text-muted)]" />
                <span className="font-medium text-[var(--text)]">{activeNav.label}</span>
              </>
            )}
          </div>

          {/* Right: structured group of system + personal actions */}
          <div className="ml-auto flex items-center divide-x divide-[var(--border)]">
            {/* System status group */}
            <div className="flex items-center gap-3 pr-3 text-xs">
              <HealthDot ok={health.data?.db} label="DB" />
              <HealthDot ok={health.data?.auth} label="Auth" />
              <span className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text)]">{modules?.length ?? 0}</span>{" "}
                modules
              </span>
            </div>

            {/* Theme group (popover) */}
            <div className="relative px-3">
              <button
                onClick={() => setThemeOpen((o) => !o)}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                title="Theme"
              >
                <Sun size={16} />
              </button>
              {themeOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setThemeOpen(false)}
                  />
                  <div className="absolute right-0 top-full z-50 mt-2 w-[420px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl">
                    <ThemeSwitcher />
                  </div>
                </>
              )}
            </div>

            {/* Knowledge + Account */}
            <div className="flex items-center gap-1 pl-3">
              <button
                onClick={() => setKnowledge(true)}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                title="Knowledge (⌘?)"
              >
                <BookOpen size={16} />
              </button>
              <button
                onClick={() => navigate("/settings")}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                title="Account"
              >
                <CircleUser size={16} />
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-5">
          <Outlet />
        </div>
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
    <span className="flex items-center gap-1.5" title={`${label}: ${ok ? "ok" : "offline"}`}>
      <span
        className={`h-2 w-2 rounded-full ${
          ok ? "bg-emerald-500" : "bg-neutral-500"
        }`}
      />
      <span className="text-[var(--text-muted)]">{label}</span>
    </span>
  );
}
