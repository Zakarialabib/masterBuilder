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
  X,
  BookOpen,
  CircleUser,
  Store,
  ShieldCheck,
  Users,
  UserCog,
  CheckSquare,
  Monitor,
  ListMusic,
  Receipt,
  SlidersHorizontal,
  Palette,
  Wrench,
  FlaskConical,
} from "lucide-react";
import { useUi } from "@/stores";
import { useAuth, useHealth, useModules } from "@/hooks";
import { useTheme } from "@/components/theme/ThemeProvider";
import { CommandPalette } from "./CommandPalette";
import { SetupWizard } from "@/components/modules/SetupWizard";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { KnowledgeDrawer } from "@/components/docs/KnowledgeDrawer";
import { ipc } from "@/bindings/internal";
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";

const nav: { to: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; end?: boolean; section: string; devOnly?: boolean }[] = [
  { to: "/", label: "nav.dashboard", icon: LayoutDashboard, end: true, section: "nav.section.workspace" },
  { to: "/modules", label: "nav.modules", icon: Boxes, section: "nav.section.workspace", devOnly: true },
  { to: "/catalog", label: "nav.catalog", icon: Store, section: "nav.section.workspace", devOnly: true },
  { to: "/roles", label: "nav.roles", icon: ShieldCheck, section: "nav.section.workspace", devOnly: true },
  { to: "/users", label: "nav.users", icon: UserCog, section: "nav.section.workspace", devOnly: true },
  { to: "/database", label: "nav.database", icon: Database, section: "nav.section.data", devOnly: true },
  { to: "/crud", label: "nav.crud", icon: Table2, section: "nav.section.data", devOnly: true },
  { to: "/config", label: "nav.config", icon: SlidersHorizontal, section: "nav.section.data", devOnly: true },
  { to: "/models", label: "nav.models", icon: Layers, section: "nav.section.data", devOnly: true },
  { to: "/cratelab", label: "Crate Lab", icon: FlaskConical, section: "nav.section.build", devOnly: true },
  { to: "/automation", label: "nav.automation", icon: Zap, section: "nav.section.build", devOnly: true },
  { to: "/blocks", label: "nav.blocks", icon: Blocks, section: "nav.section.build", devOnly: true },
  { to: "/contacts", label: "nav.contacts", icon: Users, section: "nav.section.modules" },
  { to: "/tasks", label: "nav.tasks", icon: CheckSquare, section: "nav.section.modules" },
  { to: "/displays", label: "nav.displays", icon: Monitor, section: "nav.section.modules" },
  { to: "/playlists", label: "nav.playlists", icon: ListMusic, section: "nav.section.modules" },
  { to: "/invoices", label: "nav.invoices", icon: Receipt, section: "nav.section.modules" },
  { to: "/logs", label: "nav.logs", icon: ScrollText, section: "nav.section.system", devOnly: true },
  { to: "/settings", label: "nav.settings", icon: Cog, section: "nav.section.system" },
  { to: "/theming", label: "nav.theming", icon: Palette, section: "nav.section.system", devOnly: true },
];

export function AppShell() {
  const { dark, sidebarCollapsed, toggleDark, toggleSidebar, firstRun, dismissFirstRun, devMode, toggleDevMode } = useUi();
  const { logout } = useAuth();
  const health = useHealth();
  const { data: modules, refetch } = useModules();
  const navigate = useNavigate();
  const location = useLocation();
  const { surface } = useTheme();
  // Liquid-glass is opt-in: only apply the glass paint when data-surface="glass"
  // (the --glass-* tokens live inside that selector; under flat this stays inert).
  const glassCls = surface === "glass" ? " glass-surface" : "";
  const [knowledge, setKnowledge] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const { t } = useTranslation();
  // Mobile (<md) off-canvas drawer state.
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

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

  const visibleNav = devMode ? nav : nav.filter((n) => !n.devOnly);
  const activeNav = visibleNav.find((n) =>
    n.end ? location.pathname === n.to : location.pathname.startsWith(n.to),
  );

  return (
    <div className="flex h-full">
      <a href="#main" className="skip-link">
        {t("a11y.skipToMain")}
      </a>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary"
        className={`${
          sidebarCollapsed ? "md:w-16" : "md:w-60"
        } fixed inset-y-0 left-0 z-50 w-60 transform border-r border-[var(--border)] bg-[var(--surface)]${glassCls} transition-transform duration-200 md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } flex flex-col`}
      >
        <div className="flex items-center gap-2 p-4 font-semibold text-[var(--text)]">
          {/* Desktop: collapse toggle. Mobile: close drawer. */}
          <button
            onClick={() => (mobileOpen ? setMobileOpen(false) : toggleSidebar())}
            className="text-[var(--text-muted)] hover:text-[var(--text)]"
            aria-label={mobileOpen ? t("action.closeMenu") : sidebarCollapsed ? t("action.expandSidebar") : t("action.collapseSidebar")}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ background: "var(--accent)" }}
              />
              <span>{t("brand.name")}</span>
            </div>
          )}
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
          {visibleNav.map((n, i) => {
            const prev = visibleNav[i - 1];
            const showHeader = !prev || prev.section !== n.section;
            return (
              <div key={n.to}>
                {showHeader && !sidebarCollapsed && (
                  <div className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {t(n.section)}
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
                  {!sidebarCollapsed && <span className="truncate">{t(n.label)}</span>}
                </NavLink>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-[var(--border)] p-3 space-y-1">
          <button
            onClick={toggleDark}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            aria-label={dark ? t("action.lightMode") : t("action.darkMode")}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            {!sidebarCollapsed && <span>{dark ? t("action.lightMode") : t("action.darkMode")}</span>}
          </button>
          <button
            onClick={() => logout.mutate()}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            aria-label={t("action.logout")}
          >
            <LogOut size={18} />
            {!sidebarCollapsed && <span>{t("action.logout")}</span>}
          </button>
        </div>
      </aside>

      <main id="main" tabIndex={-1} aria-label="Main content" className="flex-1 flex flex-col min-w-0 outline-none">
        {/* Top bar: cleanly grouped into [search | breadcrumb | actions] */}
        <header aria-label="Top bar" className={`flex items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)]${glassCls} px-4 py-2.5`}>
          {/* Mobile: hamburger to open the drawer */}
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] md:hidden"
            aria-label={t("action.openMenu")}
          >
            <Menu size={18} />
          </button>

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
              <HealthDot ok={health.data?.db} label={t("health.db")} />
              <HealthDot ok={health.data?.auth} label={t("health.auth")} />
              <span className="text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text)]">{modules?.length ?? 0}</span>{" "}
                {t("health.modules")}
              </span>
            </div>

            {/* Theme group (popover) */}
            <div className="relative px-3">
              <button
                onClick={() => setThemeOpen((o) => !o)}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                aria-label={t("action.theme")}
                aria-expanded={themeOpen}
              >
                <Sun size={16} />
              </button>
              {themeOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setThemeOpen(false)}
                    aria-hidden="true"
                  />
                  <div className={`absolute right-0 top-full z-50 mt-2 w-[420px] rounded-xl border border-[var(--border)] bg-[var(--surface)]${glassCls} p-3 shadow-2xl`}>
                    <ThemeSwitcher />
                  </div>
                </>
              )}
            </div>

            {/* Builder mode toggle — reveals/hides the builder surfaces
                (Modules, Catalog, Config, Theming, Crud, …). When OFF,
                end-users see only the finished app (Dashboard + modules). */}
            <div className="flex items-center gap-2 pl-3">
              <button
                onClick={toggleDevMode}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  devMode
                    ? "bg-[var(--accent-soft)] text-[var(--text)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                }`}
                aria-pressed={devMode}
                aria-label={devMode ? t("action.builderOn") : t("action.builderOff")}
                title={devMode ? t("action.builderOn") : t("action.builderOff")}
              >
                <Wrench size={15} />
                {!sidebarCollapsed && (
                  <span className="flex items-center gap-1.5">
                    {t("action.builder")}
                    {devMode && (
                      <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        ON
                      </span>
                    )}
                  </span>
                )}
              </button>
            </div>

            {/* Knowledge + Account */}
            <div className="flex items-center gap-1 pl-3">
              <button
                onClick={() => setKnowledge(true)}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                aria-label={t("action.knowledge")}
              >
                <BookOpen size={16} />
              </button>
              <button
                onClick={() => navigate("/settings")}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                aria-label={t("action.account")}
              >
                <CircleUser size={16} />
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-5 pb-20 md:pb-5">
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

      {/* Mobile bottom tab bar (Phase G): primary destinations on small screens. */}
      <nav
        aria-label="Primary mobile"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur md:hidden"
      >
        {visibleNav
          .filter((n) =>
            ["/", "/modules", "/catalog", "/database", "/settings"].includes(n.to),
          )
          .map((n) => {
            const isActive = n.end
              ? location.pathname === n.to
              : location.pathname.startsWith(n.to);
            const Icon = n.icon;
            return (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition ${
                  isActive
                    ? "text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <Icon size={20} />
                <span>{n.label}</span>
              </NavLink>
            );
          })}
      </nav>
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
        aria-hidden="true"
      />
      <span className="text-[var(--text-muted)]">{label}</span>
    </span>
  );
}
