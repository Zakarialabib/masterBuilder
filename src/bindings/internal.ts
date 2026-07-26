// Hand-maintained IPC type bindings — single source of truth for the frontend.
// Mirrors src-tauri/src/ipc/mod.rs command signatures exactly.
// We intentionally avoid tauri-specta codegen for full control (see DEVELOPER-GUIDE §IPC).
// During `tauri dev`, these call the real Rust commands. In a plain browser (no Tauri),
// every call resolves to a safe mock so the UI is still explorable.

import { invoke as tauriInvoke, type InvokeArgs } from "@tauri-apps/api/core";

export type AppResult<T> = T; // success path; errors throw `AppError`

export interface AppError {
  kind:
    | "Database"
    | "Io"
    | "Serialization"
    | "Network"
    | "Auth"
    | "NotFound"
    | "Forbidden"
    | "InvalidInput"
    | "Timeout"
    | "Busy"
    | "Internal"
    | "SubsystemInactive"
    | "SubsystemUnavailable"
    | "SubsystemNotFound";
  message: string;
}

export interface LogEntry {
  ts: string;
  level: string;
  target: string;
  message: string;
  fields: Record<string, string>;
}

export interface LogStats {
  total: number;
  errors: number;
  warns: number;
}

export interface VersionInfo {
  app: string;
  db_migration: number;
}

export interface HealthStatus {
  db: boolean;
  auth: boolean;
  modules: number;
}

export interface AppConfig {
  active_suite: string; // "signage" | "crm" | ...
  feature_flags: Record<string, boolean>;
  theme: string;
}

export interface Session {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  tenant_id?: string | null;
  role?: string | null;
}

export interface UserSummary {
  id: string;
  username: string;
  tenant_id?: string | null;
  role: string;
}

/** A persisted block (Phase H storage for the block editor). */
export interface BlockRecord {
  id: string;
  block_type: string;
  title?: string | null;
  content?: string | null;
  meta?: string | null;
  page_id?: string | null;
  position: number;
  updated_at: string;
}

export interface ProxyContentResult {
  content_type: string;
  body: string;
  encoding: "text" | "base64";
  cached: boolean;
  etag: string | null;
}

export interface Job {
  id: string;
  queue: string;
  payload: unknown;
  status: "queued" | "running" | "done" | "failed";
  created_at: string;
}

export type ModuleClassification = "infrastructure" | "optional" | "app";
export type ModuleStatus =
  | "registered"
  | "starting"
  | "active"
  | "stopping"
  | "stopped"
  | "failed";

/** Gate 1 (SDK lifecycle parity): runtime health of a single module. Internally-tagged
 * discriminated union matching the Rust `HealthStatus` (serde tag = "status"). */
export type ModuleHealth =
  | { status: "healthy" }
  | { status: "degraded"; message: string }
  | { status: "unhealthy"; message: string };

export type LicenseTier = "free" | "basic" | "pro" | "enterprise";

export interface LicenseStatus {
  tier: LicenseTier;
  key: string | null;
  active: boolean;
}

export interface ModuleInfo {
  id: string;
  name: string;
  version: string;
  classification: ModuleClassification;
  status: ModuleStatus;
  capabilities: Capability[];
  signed: boolean;
  /** Per-module config schema from the manifest (read-only until a per-module
   * config-value store + setter IPC lands). Mirrors `ConfigField` in the SDK. */
  config_fields?: ConfigField[];
  /** UI-only dependency graph for boot-order display; Rust topo_order is authoritative. */
  depends_on?: string[];
  /** Gate 4 (spec 11): effective plugin architecture (explicit manifest field
   * or derived from `mode`; embedded/standalone → "embedded"). */
  architecture?: "embedded" | "sidecar" | "wasm" | "frontend";
  /** Gate 4 (spec 11): declared sidecar/wasm protocol version, if any. */
  protocol_version?: number;
  /** Loop 2 (manifest consolidation): feature flags declared by the manifest.
   * Absent/empty when none (Rust skips serializing empty vecs). */
  feature_flags?: string[];
  /** Loop 2: tool-type tags declared by the manifest. */
  tool_types?: string[];
  /** Loop 2: app suites the module serves (e.g. ["signage","sme"]). */
  suites?: string[];
}

/// Module manifest `config_fields[]` shape (SDK `ConfigField`).
export interface ConfigField {
  key: string;
  label: string;
  /** "string" | "number" | "boolean" | "select" | "secret" (wire key `type`). */
  type: "string" | "number" | "boolean" | "select" | "secret";
  required?: boolean;
  secret?: boolean;
  hint?: string;
  default?: unknown;
}

/// Generic module detail (robust core): surfaces a manifest's tables /
/// events / capabilities / config_fields so any module renders without a
/// hand-written page.
export interface ModuleDetail {
  id: string;
  name: string;
  version: string;
  description: string;
  classification: ModuleClassification;
  status: ModuleStatus;
  capabilities: string[];
  tables: string[];
  events: string[];
  config_fields: ConfigField[];
  mode?: "embedded" | "sidecar" | "standalone";
}

  /// R capstone (first slice): a module available in the local catalog.
  export interface CatalogEntry {
    id: string;
    name: string;
    version: string;
    description: string;
    classification: ModuleClassification;
    installed: boolean;
    /** What the module provides (surfaced before install). */
    tables: string[];
    events: string[];
    capabilities: string[];
    config_keys: string[];
    /** Remote manifest URL (registry entries). */
    manifest_url?: string | null;
  }

  /// Per-module config: a flat key/value bag persisted on the host.
  export type ModuleConfig = Record<string, string>;

/// RBAC (phase T, first slice): a named set of entitlements.
export interface Role {
  id: string;
  name: string;
  entitlements: string[];
}

export type Capability =
  | "schema_provision"
  | "db_read"
  | "db_write"
  | "config_read"
  | "config_write"
  | "emit"
  | "entitlement"
  | "network_fetch"
  | "filesystem_read"
  | "filesystem_write"
  | "module_request"
  | "*";

export interface ManifestSignature {
  key_id: string;
  signature: string;
}

export interface ModuleManifest {
  id: string;
  name: string;
  description?: string;
  manifest_version?: number;
  version?: string;
  classification: ModuleClassification;
  capabilities: Capability[];
  always_active?: boolean;
  mode?: "embedded" | "sidecar" | "standalone";
  signature?: ManifestSignature | null;
  /** UI-only dependency graph for boot-order display; Rust topo_order is authoritative. */
  depends_on?: string[];
  /** Read-only reference blueprints (from sibling repos) composed into this module. Phase §52-B. */
  component_library?: ComponentRef[];
}

/** A reference-only component blueprint (no code copied into Master). */
export interface ComponentRef {
  name: string;
  source: string; // e.g. "Simple-Signage" | "smeMaster"
  path?: string; // originating file path in the reference repo
  kind?: string; // e.g. "panel" | "grid" | "dashboard" | "form"
}

export type FieldType =
  | "text"
  | "integer"
  | "real"
  | "boolean"
  | "blob"
  | "reference";

export interface ModelField {
  name: string;
  type: FieldType;
  label: string;
  nullable?: boolean;
  unique?: boolean;
  references?: string | null;
  placeholder?: string | null;
}

export interface ModelPermissions {
  read_capability?: string | null;
  write_capability?: string | null;
  entitlement?: string | null;
}

export interface ModelDef {
  id: string;
  label: string;
  description?: string;
  fields: ModelField[];
  permissions?: ModelPermissions;
  suite?: string;
}

export type AutomationActionType = "emit" | "webhook" | "db_insert" | "module_request";

export interface AutomationActionEmit {
  type: "emit";
  name: string;
  payload: unknown;
}
export interface AutomationActionWebhook {
  type: "webhook";
  url: string;
  secret?: string | null;
}
export interface AutomationActionDbInsert {
  type: "db_insert";
  table: string;
  values: Record<string, unknown>;
}
export interface AutomationActionModuleRequest {
  type: "module_request";
  req: unknown;
}
export type AutomationAction =
  | AutomationActionEmit
  | AutomationActionWebhook
  | AutomationActionDbInsert
  | AutomationActionModuleRequest;

export interface AutomationRule {
  id: string;
  name: string;
  trigger_event: string;
  active: boolean;
  actions: AutomationAction[];
}

export interface WebhookEndpoint {
  id: string;
  event: string;
  url: string;
  secret?: string | null;
  active: boolean;
}

export type EventLogEntry = [string, unknown, string];

export interface ColumnMeta {
  name: string;
  type: string;
  notnull: boolean;
  pk: boolean;
  unique: boolean;
}

export interface TableInfo {
  name: string;
  columns: ColumnMeta[];
  row_count: number;
}

export interface ColumnDef {
  name: string;
  type: string;
  nullable: boolean;
  primary_key: boolean;
  unique: boolean;
}

export interface CreateTableRequest {
  name: string;
  columns: ColumnDef[];
  drop_if_exists: boolean;
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface Filter {
  column: string;
  op: string; // = != > < >= <= like
  value: unknown;
}

export interface QueryRequest {
  table: string;
  filters?: Filter[];
  order_by?: string;
  desc?: boolean;
  limit?: number;
  offset?: number;
}

export interface WindowInfo {
  label: string;
  title: string;
  url: string;
}

/// V1 (migrations & file import) — import request shape mirrored from Rust.
export type DbImportKind = "Sql" | "Db" | "Bundle";
export interface DbImportRequest {
  kind: DbImportKind;
  /// File content: raw SQL text, base64 `.db`/`.sqlite`, or JSON bundle text.
  content: string;
}
export interface DbImportResult {
  statements: number;
  tables: string[];
}

// ---- environment detection ----
const hasTauri =
  typeof window !== "undefined" &&
  "__TAURI_INTERNALS__" in window;

async function invoke<T>(cmd: string, args?: InvokeArgs): Promise<T> {
  if (hasTauri) {
    return tauriInvoke<T>(cmd, args);
  }
  // Browser mock fallback (no Tauri runtime).
  return browserMock<T>(cmd, args);
}

function browserMock<T>(cmd: string, args: InvokeArgs | undefined): Promise<T> {
  const a = (args ?? {}) as Record<string, unknown>;
  switch (cmd) {
    case "ping":
      return Promise.resolve("pong" as unknown as T);
    case "version":
      return Promise.resolve({ app: "0.1.0", db_migration: 1 } as unknown as T);
    case "health":
      return Promise.resolve({ db: false, auth: false, modules: 0 } as unknown as T);
    case "modules_list":
      // Browser mock: a small sample so the Modules list (health badges,
      // suites pills, architecture tags) is explorable without Tauri.
      return Promise.resolve([
        {
          id: "sample_module",
          name: "Sample Module",
          version: "0.1.0",
          classification: "app",
          status: "active",
          capabilities: ["db_read", "db_write", "emit"],
          signed: false,
          architecture: "sidecar",
          protocol_version: 1,
          feature_flags: ["sample_flag"],
          tool_types: ["query"],
          suites: ["signage", "sme"],
        },
        {
          id: "sme_ledger",
          name: "SME Ledger",
          version: "0.2.0",
          classification: "app",
          status: "inactive",
          capabilities: ["db_read", "db_write"],
          signed: true,
          feature_flags: ["double_entry"],
          tool_types: ["report"],
          suites: ["sme"],
        },
        {
          id: "signage_playlist",
          name: "Signage Playlist",
          version: "1.0.0",
          classification: "app",
          status: "active",
          capabilities: ["db_read", "emit"],
          signed: true,
          suites: ["signage"],
        },
      ] as unknown as T);
    case "module_health":
      // Browser mock: plausible per-module health so badges render.
      return Promise.resolve({
        sample_module: { status: "degraded", message: "Mock: sidecar heartbeat slow" },
      } as unknown as T);
    case "module_manifest":
      // Browser mock: no manifest store; return a generic detail so the
      // module detail page can be exercised without Tauri.
      return Promise.resolve({
        id: "sample_module",
        name: "Sample Module",
        version: "0.1.0",
        description: "Browser-mock module detail.",
        classification: "internal",
        status: "registered",
        capabilities: ["db_read", "db_write", "emit"],
        tables: ["sample_rows"],
        events: ["sample.created"],
        config_fields: [],
      } as unknown as T);
    case "catalog_list":
      // Browser mock: no real catalog dir; return a small static sample so the
      // catalog UI can be exercised without Tauri.
      return Promise.resolve([
        {
          id: "sample_catalog_module",
          name: "Sample Catalog Module",
          version: "0.1.0",
          description: "Browser-mock catalog entry.",
          classification: "optional",
          installed: false,
          tables: ["widgets"],
          events: [],
          capabilities: ["db_read", "db_write"],
          config_keys: ["refresh_interval"],
        },
      ] as unknown as T);
    case "catalog_install":
      return Promise.resolve({
        id: "sample_catalog_module",
        name: "Sample Catalog Module",
        version: "0.1.0",
        classification: "optional",
        status: "active",
        capabilities: [],
        signed: false,
        config_fields: [],
      } as unknown as T);
    case "catalog_fetch":
      // Browser mock: no real network; return a static entry so the remote
      // catalog flow can be exercised without Tauri.
      return Promise.resolve({
        id: "remote_catalog_module",
        name: "Remote Catalog Module",
        version: "0.1.0",
        description: "Browser-mock remote catalog entry.",
        classification: "optional",
        installed: false,
        tables: ["remote_rows"],
        events: [],
        capabilities: ["db_read", "db_write"],
        config_keys: ["api_key"],
        manifest_url: null,
      } as unknown as T);
    case "catalog_install_remote":
    case "catalog_registry_fetch":
      return Promise.resolve([] as unknown as T);
    case "config_set_module":
      return Promise.resolve(undefined as unknown as T);
    case "config_get_module":
      // Browser mock: return a small static bag keyed by module.
      return Promise.resolve({
        api_key: "mock-key",
        refresh_interval: "30",
      } as unknown as T);
    case "log_recent":
      return Promise.resolve([] as unknown as T);
    case "auth_session":
      return Promise.resolve(null as unknown as T);
    case "auth_force_change_required":
      return Promise.resolve(false as unknown as T);
    case "config_get":
      return Promise.resolve({
        active_suite: "signage",
        feature_flags: {},
        theme: "dark",
      } as unknown as T);
    case "db_import_file":
      // Browser mock: no real DB engine; report a no-op result so the UI flow
      // (preview→apply) can be exercised without Tauri.
      return Promise.resolve({
        statements: 0,
        tables: [],
      } as unknown as T);
    case "window_list":
      return Promise.resolve([] as unknown as T);
    case "queue_pending":
      return Promise.resolve(0 as unknown as T);
    case "proxy_content":
      return Promise.resolve({
        content_type: "text/plain",
        body: "browser-mock",
        encoding: "text",
        cached: false,
        etag: null,
      } as unknown as T);
    case "window_create":
      return Promise.resolve({
        label: String(a.label ?? "win"),
        title: String(a.title ?? ""),
        url: String(a.route ?? ""),
      } as unknown as T);
    case "db_list_tables":
      return Promise.resolve(["demo_items"] as unknown as T);
    case "db_describe_table":
      return Promise.resolve({
        name: String(a.table ?? "t"),
        columns: [
          { name: "id", type: "INTEGER", notnull: true, pk: true, unique: false },
          { name: "title", type: "TEXT", notnull: false, pk: false, unique: false },
        ],
        row_count: 2,
      } as unknown as T);
    case "db_select":
      return Promise.resolve({
        columns: ["id", "title"],
        rows: [
          { id: 1, title: "Sample A" },
          { id: 2, title: "Sample B" },
        ],
      } as unknown as T);
    case "db_create_table":
    case "db_drop_table":
    case "db_insert":
    case "db_update":
    case "db_delete":
      return Promise.resolve(0 as unknown as T);
    case "block_save": {
      const a = args as { id?: string; block_type?: string; title?: string | null; content?: string | null; meta?: string | null; page_id?: string | null; position?: number };
      return Promise.resolve({
        id: a.id ?? "block-1",
        block_type: a.block_type ?? "text",
        title: a.title ?? null,
        content: a.content ?? null,
        meta: a.meta ?? null,
        page_id: a.page_id ?? null,
        position: a.position ?? 0,
        updated_at: new Date().toISOString(),
      } as unknown as T);
    }
    case "block_list":
      return Promise.resolve([
        {
          id: "block-1",
          block_type: "text",
          title: "Welcome block",
          content: "Edit me in the block editor.",
          meta: null,
          page_id: null,
          position: 0,
          updated_at: new Date().toISOString(),
        },
      ] as unknown as T);
    case "auth_login":
      return Promise.resolve({
        id: "mock-session",
        user_id: "admin",
        token: "mock-token",
        expires_at: new Date(Date.now() + 7 * 864e5).toISOString(),
        tenant_id: "root",
        role: "admin",
      } as unknown as T);
    case "user_list":
      return Promise.resolve([
        { id: "admin", username: "admin", tenant_id: "root", role: "admin" },
      ] as unknown as T);
    case "user_create":
    case "user_set_tenant":
    case "user_set_role":
      return Promise.resolve(undefined as unknown as T);
    case "license_status":
      return Promise.resolve({
        tier: "free",
        key: null,
        active: false,
      } as unknown as T);
    case "license_activate":
      // Mock: any PRO-/ENT-/BASIC- key sets the matching tier.
      return Promise.resolve({
        tier: String((a.key ?? "free")).toLowerCase().startsWith("pro")
          ? "pro"
          : String(a.key ?? "").toLowerCase().startsWith("ent")
          ? "enterprise"
          : "basic",
        key: a.key ?? null,
        active: true,
      } as unknown as T);
    case "entitlement_check":
      return Promise.resolve(false as unknown as T);
    // RBAC (phase T, first slice) — browser mocks
    case "rbac_list_roles":
      return Promise.resolve([] as unknown as T);
    case "rbac_create_role":
      return Promise.resolve({
        id: (a.id as string) ?? "role",
        name: (a.name as string) ?? "Role",
        entitlements: [],
      } as unknown as T);
    case "rbac_grant_entitlement":
    case "rbac_revoke_entitlement":
      return Promise.resolve({
        id: (a.role_id as string) ?? "role",
        name: "Role",
        entitlements: [],
      } as unknown as T);
    case "rbac_assign_role":
    case "rbac_unassign_role":
    case "rbac_check":
      return Promise.resolve(false as unknown as T);
    case "model_list":
      return Promise.resolve([] as unknown as T);
    case "model_get":
      return Promise.resolve({
        id: "sample",
        label: "Sample",
        description: "",
        fields: [{ name: "name", type: "text", label: "Name" }],
        permissions: { entitlement: null },
        suite: "business",
      } as unknown as T);
    case "model_save":
    case "model_ensure_table":
    case "log_clear":
      return Promise.resolve(undefined as unknown as T);
    case "log_stats":
      return Promise.resolve({ total: 0, errors: 0, warns: 0 } as unknown as T);
    case "automation_rule_list":
    case "webhook_list":
    case "event_log":
      return Promise.resolve([] as unknown as T);
    case "automation_rule_save":
    case "automation_rule_delete":
    case "webhook_save":
    case "webhook_delete":
    case "module_sign":
      return Promise.resolve({
        key_id: "dev",
        signature: "b64mock",
      } as unknown as T);
    case "module_verify":
      return Promise.resolve(true as unknown as T);
    case "module_rescan":
      return Promise.resolve(0 as unknown as T);
    case "module_update_manifest":
      return Promise.resolve({
        id: (args as { id?: string }).id ?? "sample_module",
        name: "Sample Module",
        classification: "internal",
        capabilities: ["db_read", "db_write", "emit"],
      } as unknown as T);
    case "docs_list":
      return Promise.resolve(["PLAN.md", "DECISIONS.md"] as unknown as T);
    case "docs_read":
      return Promise.resolve("# Docs\n\nSelf-learning knowledge base (mock)." as unknown as T);
    case "event_publish":
      return Promise.resolve(undefined as unknown as T);
    default:
      // unknown command -> no-op success
      return Promise.resolve(undefined as unknown as T);
  }
}

// ---- command wrappers (stable surface for hooks) ----
export const ipc = {
  ping: () => invoke<string>("ping"),
  version: () => invoke<VersionInfo>("version"),
  health: () => invoke<HealthStatus>("health"),
  logRecent: (n?: number) => invoke<LogEntry[]>("log_recent", { n }),
  logClear: () => invoke<void>("log_clear"),
  logStats: () => invoke<LogStats>("log_stats"),
  logEvent: (level: string, target: string, message: string) =>
    invoke<void>("log_event", { level, target, message }),
  configGet: () => invoke<AppConfig>("config_get"),
  configSetFlag: (key: string, value: boolean) =>
    invoke<void>("config_set_flag", { key, value }),
  configReset: () => invoke<void>("config_reset"),
  authLogin: (username: string, password: string) =>
    invoke<Session>("auth_login", { username, password }),
  authLogout: (token: string) => invoke<void>("auth_logout", { token }),
  authSession: () => invoke<Session | null>("auth_session"),
  authForceChangeRequired: () => invoke<boolean>("auth_force_change_required"),
  userList: () => invoke<UserSummary[]>("user_list"),
  userCreate: (username: string, password: string, tenantId?: string | null, role?: string | null) =>
    invoke<UserSummary>("user_create", { username, password, tenant_id: tenantId, role }),
  userSetTenant: (userId: string, tenantId?: string | null) =>
    invoke<void>("user_set_tenant", { user_id: userId, tenant_id: tenantId }),
  userSetRole: (userId: string, role: string) =>
    invoke<void>("user_set_role", { user_id: userId, role }),
  proxyContent: (url: string, maxAge?: number, force?: boolean) =>
    invoke<ProxyContentResult>("proxy_content", { url, max_age: maxAge, force }),
  queueEnqueue: (queue: string, payload: unknown) =>
    invoke<Job>("queue_enqueue", { queue, payload }),
  queuePending: (queue: string) => invoke<number>("queue_pending", { queue }),
  queueCompleted: (queue: string) =>
    invoke<Job[]>("queue_completed", { queue }),
  modulesList: () => invoke<ModuleInfo[]>("modules_list"),
  moduleManifest: (id: string) => invoke<ModuleDetail>("module_manifest", { id }),
  // R capstone (first slice): local catalog + marketplace install
  catalogList: () => invoke<CatalogEntry[]>("catalog_list"),
  catalogInstall: (id: string) => invoke<ModuleInfo>("catalog_install", { id }),
  catalogInstallRemote: (url: string) => invoke<ModuleInfo>("catalog_install_remote", { url }),
  catalogFetch: (url: string) => invoke<CatalogEntry>("catalog_fetch", { url }),
  catalogRegistryFetch: (url: string) => invoke<CatalogEntry[]>("catalog_registry_fetch", { url }),
  configSetModule: (moduleId: string, key: string, value: string) =>
    invoke<void>("config_set_module", { module_id: moduleId, key, value }),
  configGetModule: (moduleId: string) =>
    invoke<ModuleConfig>("config_get_module", { module_id: moduleId }),
  moduleStatus: (id: string) => invoke<ModuleStatus | null>("module_status", { id }),
  moduleHealth: () => invoke<Record<string, ModuleHealth>>("module_health"),
  moduleEnsureActive: (id: string) => invoke<void>("module_ensure_active", { id }),
  moduleStart: (id: string) => invoke<void>("module_start", { id }),
  moduleStop: (id: string) => invoke<void>("module_stop", { id }),
  moduleRestart: (id: string) => invoke<void>("module_restart", { id }),
  moduleRescan: () => invoke<number>("module_rescan"),
  moduleSign: (manifest: ModuleManifest) =>
    invoke<ManifestSignature>("module_sign", { manifest }),
  moduleVerify: (manifest: ModuleManifest, signature: ManifestSignature) =>
    invoke<boolean>("module_verify", { manifest, signature }),
  moduleUpdateManifest: (id: string, json: string) =>
    invoke<ModuleManifest>("module_update_manifest", { id, json }),
  docsList: () => invoke<string[]>("docs_list"),
  docsRead: (name: string) => invoke<string>("docs_read", { name }),
  modelList: () => invoke<ModelDef[]>("model_list"),
  modelGet: (id: string) => invoke<ModelDef>("model_get", { id }),
  modelSave: (def: ModelDef) => invoke<void>("model_save", { def }),
  modelEnsureTable: (id: string, dropIfExists?: boolean) =>
    invoke<void>("model_ensure_table", { id, dropIfExists }),
  modelDelete: (id: string) => invoke<void>("model_delete", { id }),
  automationRuleList: () => invoke<AutomationRule[]>("automation_rule_list"),
  automationRuleSave: (rule: AutomationRule) =>
    invoke<void>("automation_rule_save", { rule }),
  automationRuleDelete: (id: string) =>
    invoke<void>("automation_rule_delete", { id }),
  webhookList: () => invoke<WebhookEndpoint[]>("webhook_list"),
  webhookSave: (endpoint: WebhookEndpoint) =>
    invoke<void>("webhook_save", { endpoint }),
  webhookDelete: (id: string) => invoke<void>("webhook_delete", { id }),
  eventPublish: (name: string, payload: unknown) =>
    invoke<void>("event_publish", { name, payload }),
  eventLog: (limit?: number) => invoke<EventLogEntry[]>("event_log", { limit }),
  windowCreate: (
    label: string,
    title: string,
    route: string,
    width?: number,
    height?: number
  ) => invoke<WindowInfo>("window_create", { label, title, route, width, height }),
  windowClose: (label: string) => invoke<void>("window_close", { label }),
  windowList: () => invoke<WindowInfo[]>("window_list"),
  windowFocus: (label: string) => invoke<void>("window_focus", { label }),
  // ---- dynamic database (DatabaseBuilder / CrudBuilder) ----
  dbListTables: () => invoke<string[]>("db_list_tables"),
  dbDescribeTable: (table: string) =>
    invoke<TableInfo>("db_describe_table", { table }),
  dbCreateTable: (req: CreateTableRequest) =>
    invoke<void>("db_create_table", { req }),
  dbDropTable: (table: string) => invoke<void>("db_drop_table", { table }),
  dbReset: () => invoke<number>("db_reset"),
  dbSelect: (table: string, limit?: number, offset?: number) =>
    invoke<QueryResult>("db_select", { table, limit, offset }),
  dbQuery: (req: QueryRequest) => invoke<QueryResult>("db_query", { req }),
  dbInsert: (table: string, values: Record<string, unknown>) =>
    invoke<number>("db_insert", { table, values }),
  dbUpdate: (table: string, id: number, values: Record<string, unknown>) =>
    invoke<number>("db_update", { table, id, values }),
  dbDelete: (table: string, id: number) =>
    invoke<number>("db_delete", { table, id }),
  // Phase H (block editor storage)
  blockSave: (
    id: string,
    blockType: string,
    title?: string | null,
    content?: string | null,
    meta?: string | null,
    pageId?: string | null,
    position?: number,
  ) =>
    invoke<BlockRecord>("block_save", {
      id,
      block_type: blockType,
      title,
      content,
      meta,
      page_id: pageId,
      position,
    }),
  blockList: (pageId?: string | null) =>
    invoke<BlockRecord[]>("block_list", { page_id: pageId }),
  // schema evolution (phase H)
  dbAddIndex: (table: string, name: string, columns: string[], unique?: boolean) =>
    invoke<void>("db_add_index", { table, name, columns, unique }),
  dbAddColumn: (table: string, column: string, type: string, nullable?: boolean) =>
    invoke<void>("db_add_column", { table, column, type, nullable }),
  dbDropColumn: (table: string, column: string) =>
    invoke<void>("db_drop_column", { table, column }),
  dbAddForeignKey: (table: string, column: string, refTable: string, refColumn: string) =>
    invoke<void>("db_add_foreign_key", { table, column, ref_table: refTable, ref_column: refColumn }),
  dbImportFile: (req: DbImportRequest) =>
    invoke<DbImportResult>("db_import_file", { req }),
  entitlementCheck: (feature: string) => invoke<boolean>("entitlement_check", { feature }),
  // licensing
  licenseStatus: () => invoke<LicenseStatus>("license_status"),
  licenseActivate: (key: string) => invoke<LicenseStatus>("license_activate", { key }),
  // RBAC (phase T, first slice)
  rbacListRoles: () => invoke<Role[]>("rbac_list_roles"),
  rbacCreateRole: (id: string, name: string) =>
    invoke<Role>("rbac_create_role", { id, name }),
  rbacGrantEntitlement: (roleId: string, feature: string) =>
    invoke<Role>("rbac_grant_entitlement", { role_id: roleId, feature }),
  rbacRevokeEntitlement: (roleId: string, feature: string) =>
    invoke<Role>("rbac_revoke_entitlement", { role_id: roleId, feature }),
  rbacAssignRole: (actorId: string, roleId: string) =>
    invoke<void>("rbac_assign_role", { actor_id: actorId, role_id: roleId }),
  rbacUnassignRole: (actorId: string, roleId: string) =>
    invoke<void>("rbac_unassign_role", { actor_id: actorId, role_id: roleId }),
  rbacCheck: (actorId: string, feature: string) =>
    invoke<boolean>("rbac_check", { actor_id: actorId, feature }),
};

export const isTauri = hasTauri;
