/**
 * English base locale. Keys are namespaced; values mirror the exact UI strings
 * so existing component tests (which assert English text) keep passing until a
 * translation is provided. Add new keys here as more surfaces adopt `t()`.
 */
export const en = {
  nav: {
    dashboard: "Dashboard",
    modules: "Modules",
    catalog: "Catalog",
    roles: "Roles",
    database: "Database",
    crud: "Crud Builder",
    config: "Configuration",
    models: "Model Builder",
    automation: "Automation",
    blocks: "Block Editor",
    contacts: "Contacts",
    tasks: "Tasks",
    displays: "Displays",
    playlists: "Playlists",
    invoices: "Invoices",
    logs: "Logs",
    settings: "Settings",
    theming: "Theming",
    section: {
      workspace: "Workspace",
      data: "Data",
      build: "Build",
      modules: "Modules",
      system: "System",
    },
  },
  action: {
    closeMenu: "Close menu",
    openMenu: "Open menu",
    expandSidebar: "Expand sidebar",
    collapseSidebar: "Collapse sidebar",
    lightMode: "Light mode",
    darkMode: "Dark mode",
    logout: "Logout",
    theme: "Theme",
    knowledge: "Knowledge",
    account: "Account",
  },
  brand: {
    name: "Master",
  },
  a11y: {
    skipToMain: "Skip to main content",
  },
  health: {
    db: "DB",
    auth: "Auth",
    modules: "modules",
  },
  palette: {
    search: "Search…",
    placeholder: "Type a command…",
    noMatch: "No matching command",
    command: {
      goToDashboard: "Go to Dashboard",
      goToModules: "Go to Modules",
      openDatabase: "Open Database Studio",
      openCrud: "Open Crud Builder",
      openModels: "Open Model Builder",
      openAutomation: "Open Automation",
      openBlocks: "Open Block Editor",
      viewLogs: "View Logs",
      openSettings: "Open Settings",
    },
  },
  dashboard: {
    suites: "Suites",
    modules: "Modules",
    quickActions: "Quick actions",
    pickWorkspace: "Pick a workspace focus",
    jumpWorkspace: "Jump to a workspace",
  },
};

export type EnLocale = typeof en;
