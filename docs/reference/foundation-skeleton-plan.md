> ⚠️ STATUS: SUPERSEDED — stack/plan pre-dates current React 19 + Tailwind 4 + hand-maintained bindings; retained for history.

> **SUPERSEDED**  original sub-project #1 skeleton plan (early brainstorming).
> Predates the actual build and describes a different stack (React 18 + Mantine v7 + Specta auto-gen IPC + Zustand/TanStack).
> The real, implemented architecture is in docs/PLAN.md (round 2), docs/INDEX.md, and docs/ARCHITECTURE.md. Historical reference only - do not follow its stack choices.
# Foundation Skeleton — Implementation Plan (Sub-project #1)

> Scope: a runnable Tauri v2 + Rust + React + TailwindCSS + Mantine desktop app (with Android target configured) that establishes the three seams later sub-projects plug into: **module slot**, **db service**, **window manager**. No real modules, no real schema beyond what auth/logging need.

This plan is the first of 8 decomposed sub-projects (see brainstorming history). It is decision-complete: an executor can implement without further choices.

---

## Summary

Build a Cargo-workspace-based Tauri v2 desktop skeleton named `master` (bundle id `com.master.desktop`) with a React 18 + Vite + TailwindCSS + Mantine v7 frontend. The skeleton ships: dev/build pipeline, app shell (sidebar + topbar), TanStack Router, Zustand + TanStack Query state, specta auto-generated typed IPC, a rusqlite pool with WAL + migration runner, local master-password auth scaffolding (argon2) with a pluggable `AuthProvider` trait, multi-window manager, in-memory ring-buffer logger bridged to the frontend, typed `AppError` enum, light/dark theme, and Android target init. It deliberately leaves the module system, dynamic table UI, block editor, and app-specific modules to later sub-projects.

## Current State Analysis

`c:\laragon\www\master` contains **no code** — only:
- `modularized.md` — a detailed spec for a *future* modular SMEMaster architecture (704 IPC commands, 586 DB functions, 38 Zustand stores, sidecar modules). It is reference material, not existing code.
- `module-manifests/*.json` — 65 manifest stubs describing future modules.

Phase-1 reads grounded these conventions from the manifests (to mirror, not re-invent):
- `errors.json` — `AppError` thiserror enum with variants `Database, IO, Serialization, Network, Auth, NotFound, InvalidInput, Timeout, Busy, Internal, SubsystemInactive, SubsystemUnavailable, SubsystemNotFound`; converts to `SerializedError` at the IPC boundary.
- `logging.json` — in-memory ring-buffer (1000 entries) + IPC commands for retrieval/clearing; bridges the `tracing`/`log` crate output to a frontend-consumable `LogEntry`.
- `database.json` / `db.json` — SQLite pool, migrations, queries, `storage` KV table, `db:*` change events.
- `state.json` — `AppConfig` with tool toggles, `AppState` managed by Tauri.
- `bootstrap.json` — startup wiring: pool, migrations, config load, state machine restore, registry construction.
- `orchestrator.json` — `Service` trait + `ServiceRegistry`, `SubsystemRegistry` CAS state machine, watchdog.
- Manifest schema: `manifest_version: 1`, `dependencies: [{module, reason, required}]`, `tables: [{name, description, shared}]`, `events: [{name, description, direction}]`, `config_fields: [{key,label,type,required,secret,hint}]`, `always_active: bool`.

The skeleton must expose seams compatible with these, so #2 (module system) and #3 (core-essentials modules) drop in without rework. This plan therefore mirrors the above names/variants where they are already decided.

## Assumptions & Decisions (decision-complete)

| Decision | Choice | Rationale |
|---|---|---|
| Tauri version | Tauri v2 (stable) | Current; mobile support required |
| Frontend framework | React 18 + Vite | Standard Tauri stack |
| Styling | TailwindCSS + Mantine v7 | User choice; full library + existing framework-agnostic components |
| Existing components location | `src/components/ui/` | Drop-in slot for user's prebuilt components |
| Client state | Zustand | Matches modularized.md 38-store pattern |
| Server/IPC state | TanStack Query v5 | Caching, invalidation, optimistic updates |
| Routing | TanStack Router (file-based) | Type-safe, pairs with TanStack Query; alternative React Router v7 rejected for type-safety consistency with specta |
| IPC types | `specta` + `tauri-specta` | Auto-generate TS bindings from Rust; single source of truth |
| DB | `rusqlite` + `r2d2_sqlite` pool, WAL, `busy_timeout=5000` | Matches existing pattern; Rust-side control for dynamic table UI |
| Migrations | Embedded SQL files via `refinery` or hand-rolled runner | Simple, file-based, matches `migrations/0001_init.sql` convention |
| Auth v1 | Local master password (argon2id) + `AuthProvider` trait | Offline-capable; OAuth plugs in later via the trait |
| Logging | `tracing` + `tracing-subscriber` + in-memory ring buffer (1000) | Mirrors `logging.json` manifest |
| Errors | `thiserror` `AppError` + `SerializedError` at IPC boundary | Mirrors `errors.json` manifest variants exactly |
| Multi-window | `WindowManager` (create/list/close/focus) + one example secondary window | "Full scope" includes multi-window |
| Android | `tauri android init` run; Mantine responsive + Tailwind breakpoints | Target configured from day 1; mobile-polish deferred |
| Package name / bundle id | `master` / `com.master.desktop` | User choice |
| Project name (window title) | "Master" | User choice |
| Theme | Mantine `ColorScheme` light/dark, persisted in localStorage via Zustand | Minimalist default |
| Tooling | pnpm, ESLint + Prettier, Vitest, Clippy + rustfmt, `cargo-watch` optional | Standard |
| Workspace layout | `crates/core` (app binary) + `crates/modules/` + `crates/binaries/` (empty slots) | Ready for Sub-project #2 |

**Out of scope (deferred):** real modules, module manifest parser, module transport impls, dynamic table-management UI, block editor, app-specific (signage/CRM) modules, OAuth flows, AI layer. These are explicitly sub-projects #2–#8.

---

## Proposed Changes

### A. Workspace root

**`Cargo.toml`** — workspace manifest.
- `[workspace] members = ["crates/core"]`, resolver = "2"
- `[workspace.package]` — `version = "0.1.0"`, `edition = "2021"`, `rust-version = "1.78"`
- `[workspace.dependencies]` — shared deps with versions: `tauri = { version = "2", features = ["..."] }`, `serde`, `serde_json`, `specta = "2"`, `tauri-specta = { version = "2", features = ["derive", "export"] }`, `tokio = { version = "1", features = ["full"] }`, `rusqlite = { version = "0.31", features = ["bundled", "chrono"] }`, `r2d2`, `r2d2_sqlite`, `thiserror`, `anyhow`, `tracing`, `tracing-subscriber`, `argon2`, `rand`, `chrono`, `uuid`, `parking_lot`. Each crate references them via `workspace = true`.

**`rust-toolchain.toml`** — pin stable channel, add `clippy` and `rustfmt` components.

**`.gitignore`** — `target/`, `node_modules/`, `dist/`, `src/bindings/`, `src-tauri/gen/`, `*.log`, `.env`.

**`README.md`** — short: how to run (`pnpm install`, `pnpm tauri dev`), where things live, what's deferred. (Only file allowed beyond code since it's a new project root artifact.)

### B. Core crate — `crates/core/`

**`crates/core/Cargo.toml`** — binary crate `master`; depends on workspace deps; `build.rs` triggers tauri-specta generation; `[[bin]] name = "master"`.

**`crates/core/tauri.conf.json`** — Tauri v2 config:
- `productName = "Master"`, `version = "0.1.0"`, `identifier = "com.master.desktop"`
- `build.frontendDist = "../../dist"`, `build.devUrl = "http://localhost:1420"`, `build.beforeDevCommand = "pnpm dev"`, `build.beforeBuildCommand = "pnpm build"`
- `app.windows[0]`: title "Master", 1280x800, min 800x600, `center`, `resizable`
- `app.security`: default CSP, `assetProtocol` enable
- `bundle`: targets `["msi","nsis","deb","appimage"]`, icon set (placeholder)
- `plugins`: empty for now

**`crates/core/build.rs`** — invokes `tauri_specta::Builder::new().commands([...]).events([...]).export(specta_typescript::Typescript::default(), "../../src/bindings/internal.ts")`.

**`crates/core/src/main.rs`** — `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]`; calls `master_core::run()`.

**`crates/core/src/lib.rs`** — `run()`:
- Install panic hook → push to ring buffer + emit `system:panic` event.
- Init `tracing_subscriber` (fmt + EnvFilter) + a custom layer that mirrors records into the `LogRingBuffer` (shared state).
- Build `AppState` (DbPool, LogRingBuffer, WindowManager handle, AuthState).
- Run migrations on startup.
- `tauri::Builder::default().plugin(...).manage(app_state).invoke_handler(tauri_specta::generate_handler![...]).setup(...).run(err_to_msg)`.

**`crates/core/src/error.rs`** — `AppError` thiserror enum mirroring `errors.json` variants exactly:
```rust
#[derive(Debug, thiserror::Error, specta::Type, serde::Serialize)]
#[serde(tag = "kind", content = "message")]
pub enum AppError {
    #[error("database error: {0}")] Database(String),
    #[error("io error: {0}")] Io(String),
    #[error("serialization error: {0}")] Serialization(String),
    #[error("network error: {0}")] Network(String),
    #[error("auth error: {0}")] Auth(String),
    #[error("not found: {0}")] NotFound(String),
    #[error("invalid input: {0}")] InvalidInput(String),
    #[error("timeout: {0}")] Timeout(String),
    #[error("busy: {0}")] Busy(String),
    #[error("internal error: {0}")] Internal(String),
    #[error("subsystem inactive: {0}")] SubsystemInactive(String),
    #[error("subsystem unavailable: {0}")] SubsystemUnavailable(String),
    #[error("subsystem not found: {0}")] SubsystemNotFound(String),
}
```
- `SerializedError` is the serde representation above (tag+content). IPC commands return `Result<T, AppError>`; tauri-specta exposes them to TS as a discriminated union.

**`crates/core/src/state.rs`** — `AppState` (Tauri-managed):
```rust
pub struct AppState {
    pub db: DbPool,
    pub logs: Arc<LogRingBuffer>,
    pub windows: Arc<WindowManager>,
    pub auth: Arc<RwLock<AuthState>>,
    pub modules: Arc<ModuleRegistryStub>,
}
```

### C. DB service — `crates/core/src/db/`

**`mod.rs`** — `DbPool` newtype over `r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>`.
- `open(path)` — create pool, `max_size=8`, `connection_timeout=10s`.
- `conn()` → `PooledConnection`; helper `execute`, `query`, `query_one` (typed via serde where trivial; raw `rusqlite` rows otherwise).
- Enable WAL + `busy_timeout=5000` + foreign_keys ON on every connection via a `customization` callback.
- Path: Tauri `app_data_dir`/`master.db` (create dir if missing). Fallback `:memory:` for tests.

**`migrations.rs`** — minimal hand-rolled runner:
- Table `schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT)`.
- Walk `migrations/*.sql` sorted, apply unapplied in a transaction, record version. (No external `refinery` dep — keeps it simple; switchable later.)
- `current_version()` for the system IPC command.

**`migrations/0001_init.sql`** — only what the skeleton needs:
- `schema_migrations`, `app_meta (key TEXT PRIMARY KEY, value TEXT)`,
- `users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
- `sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), token TEXT UNIQUE NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`,
- `storage (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)` — KV table matching `database.json`.
- Seed a default admin user with a placeholder hash on first run if no users exist (force password change on first login — flagged in `app_meta`).

### D. Logging — `crates/core/src/logging.rs`

- `LogEntry { ts, level, target, message, fields: HashMap<String,String> }` (specta::Type, serde::Serialize).
- `LogRingBuffer` — `parking_lot::Mutex<VecDeque<LogEntry>>`, cap 1000, `push`, `recent(n)`, `clear`.
- A `tracing_subscriber::Layer` impl that converts `Event` → `LogEntry` and pushes to the ring buffer.
- `tracing` macros usable throughout the crate (`info!`, `warn!`, `error!`).

### E. Window manager — `crates/core/src/windows/mod.rs`

- `WindowManager` — wraps `AppHandle`; `create(label, title, url, size)`, `close(label)`, `focus(label)`, `list() -> Vec<WindowInfo>`.
- Creates a Tauri `WebviewWindow` with a given route URL (frontend handles routing via the URL).
- One example secondary window: `about://about` (an "About Master" window) to prove multi-window works.

### F. Auth — `crates/core/src/auth/`

**`mod.rs`** — `AuthState { session: Option<Session> }`, `AuthService` over `DbPool`.
- `login(username, password)` → argon2id verify → create `Session` (random token via `rand`) → store in `sessions` → return `Session`.
- `logout(token)` → delete session.
- `current(token)` → validate session row, check `expires_at`.
- `ensure_default_user()` — seed admin with a known default password if no users (records `app_meta.force_pw_change = 1`).

**`provider.rs`** — `AuthProvider` trait:
```rust
#[async_trait::async_trait]
pub trait AuthProvider: Send + Sync {
    async fn login(&self, creds: LoginCredentials) -> Result<Session, AppError>;
    async fn logout(&self, token: &str) -> Result<(), AppError>;
    async fn validate(&self, token: &str) -> Result<Session, AppError>;
}
```
- `LoginCredentials` enum (`Local { username, password }`, `OAuth { provider, code }` reserved for later).

**`local.rs`** — `LocalProvider` implementing `AuthProvider` using argon2id; the default provider wired in `lib.rs`.

### G. Module slot (stub for Sub-project #2) — `crates/core/src/modules/`

**`mod.rs`** — `ModuleRegistryStub` returning empty lists:
- `list() -> Vec<ModuleInfo>` (empty), `get_status(id) -> Option<ModuleStatus>` (None), `ensure_active(id) -> Result<()>` (returns `SubsystemNotFound`).
- `ModuleStatus` enum: `Registered | Starting | Active | Stopping | Stopped | Failed` (mirrors `modularized.md` §4.1) — defined now so the frontend type is stable.
- `ModuleInfo { id, name, version, status }` (specta::Type).
- `ModuleTransport` trait declared but not implemented (Sub-project #2 fills it).

This is intentionally a stub; the frontend `useModules()` hook consumes the generated types and will work unchanged once #2 replaces the stub.

### H. IPC commands — `crates/core/src/ipc/`

All commands are `#[tauri::command]` + `#[specta::specta]`, returning `Result<T, AppError>`. Registered via `tauri_specta::generate_handler!`.

**`system.rs`** — `ping() -> String`, `version() -> VersionInfo { app, rust, build, db_migration }`, `health() -> HealthStatus { db: bool, auth: bool, modules: usize }`.

**`log.rs`** — `log_recent(n: Option<usize>) -> Vec<LogEntry>`, `log_clear()`, `log_event(level, target, message)` (frontend→rust forwarding, mirrors `logging.json`).

**`window.rs`** — `window_create(label, title, route, width?, height?)`, `window_close(label)`, `window_list() -> Vec<WindowInfo>`, `window_focus(label)`.

**`auth.rs`** — `auth_login(username, password) -> Session`, `auth_logout()`, `auth_session() -> Option<Session>`, `auth_change_password(old, new)`, `auth_force_change_required() -> bool`.

**`modules.rs`** — `modules_list() -> Vec<ModuleInfo>`, `module_status(id) -> Option<ModuleStatus>`, `module_ensure_active(id) -> Result<()>` (all no-ops/stub now).

### I. Frontend — `src/`

**`src/main.tsx`** — `createRoot`; mount `<MantineProvider>` (with `ColorSchemeScript` for no-flash) + `<QueryClientProvider>` + `<RouterProvider>`. Init dev log sink (forwards `console.error` to `log_event`).

**`src/App.tsx`** — `<RouterProvider router={router} />` + global `<ErrorBoundary>`.

**`src/routes/__root.tsx`** — `AppShell`:
- `<Mantine` `AppShell` with `Navbar` (collapsible sidebar) + `Header` (topbar) + `<Outlet />`.
- Sidebar nav items: Home, Settings, Logs (dev), About (opens secondary window). Empty "Modules" section (renders `useModules()` list — empty now).
- Topbar: theme toggle, user menu (logout), health badge (from `useHealth`).
- Route guard: if no session → redirect to `/login`.

**`src/routes/index.tsx`** — Dashboard: welcome card, version info, health cards (db, auth, modules count), quick links.

**`src/routes/login.tsx`** — Mantine `PasswordInput` + `TextInput`; calls `auth_login`; on success sets session store + redirects. If `force_pw_change`, shows change-password form.

**`src/routes/settings.tsx`** — theme toggle, about info, link to open About window.

**`src/routes/(dev)/logs.tsx`** — live log viewer (polls `log_recent` via TanStack Query, auto-scroll), clear button.

**`src/components/ui/`** — your framework-agnostic reusable components dropped in (placeholder files only if you haven't supplied them; the plan assumes you paste them here during implementation).

**`src/components/shell/`** — `Sidebar.tsx`, `Topbar.tsx`, `CommandPalette.tsx` (Mantine `Spotlight`-based, ⌘K).

**`src/lib/ipc.ts`** — imports generated bindings from `src/bindings/internal.ts`; re-exports typed wrappers.

**`src/lib/tauri.ts`** — `invoke`/`listen` helpers (thin re-export of `@tauri-apps/api`).

**`src/lib/query.tsx`** — `QueryClient` with sensible defaults (staleTime 30s, retry 1, error to Mantine notification).

**`src/stores/session.ts`** — Zustand: `{ session, setSession, clear }`, persist token to `sessionStorage`.

**`src/stores/ui.ts`** — Zustand + `mantine-persist`/localStorage: `{ colorScheme, toggleSidebarCollapsed }`.

**`src/hooks/useAuth.ts`** — wraps auth IPC in TanStack Query (login mutation, session query, logout mutation).

**`src/hooks/useModules.ts`** — MODULE SLOT: `useQuery('modules', modules_list)`; returns `{ modules, ensureActive }`. Empty now; stable hook signature for #2.

**`src/hooks/useHealth.ts`** — polls `health()` every 30s.

**`src/styles/globals.css`** — Tailwind `@tailwind` directives + `@import "@mantine/core/styles.css"` + CSS vars for theme.

**`vite.config.ts`** — React plugin, `@tanstack/router-plugin` for file-based routes, `127.0.0.1:1420` dev server, `clearScreen: false`, alias `@` → `src`.

**`tailwind.config.ts`** — `content: ['./src/**/*']`, `darkMode: 'class'`, extend theme to match Mantine tokens (optional).

**`tsconfig.json`** — strict, `paths: { "@/*": ["src/*"] }`, include `src/bindings`.

**`eslint.config.js`** — flat config, `@typescript-eslint`, `react`, `react-hooks`, Prettier integration.

**`package.json`** scripts: `dev` (vite), `build` (vite build), `preview`, `tauri` (taauri), `lint`, `format`, `test` (vitest), `typecheck`. Deps: `react`, `react-dom`, `@tauri-apps/api`, `@tauri-apps/plugin-*` (none yet), `@mantine/*`, `@tanstack/react-query`, `@tanstack/react-router`, `zustand`, `tailwindcss`, `vite`, `vitest`.

### J. Android target

- Run `pnpm tauri android init` (creates `crates/core/gen/android`).
- Add `@tauri-apps/plugin-os` if needed for `app_data_dir` on mobile.
- Configure `tauri.conf.json` mobile section (min SDK, etc.) with defaults.
- Verify `pnpm tauri android build --debug` produces an APK (polish deferred).
- Note: the multi-window `WindowManager` may need to fall back to single-window on Android; add a runtime check `if cfg!(target_os = "android")` that opens routes in-tab instead of new windows. (Mobile-polish is out of scope; just ensure no crash.)

---

## Verification

The skeleton is "done" when all of the following pass:

1. **Build:** `pnpm install && pnpm tauri dev` launches the Master window on desktop with HMR working.
2. **IPC types:** `src/bindings/internal.ts` is regenerated on `cargo build`; `pnpm typecheck` passes with zero type errors using the generated types.
3. **DB:** On first run, `master.db` is created in `app_data_dir`, migrations apply (schema_migrations records version 1), the default admin user is seeded, and `health().db === true`.
4. **Auth:** Login with seeded credentials succeeds; a session row appears; logout clears it; an unauthenticated visit to `/` redirects to `/login`; force-change-password flow triggers on first login.
5. **Logging:** `info!`/`warn!`/`error!` from Rust appear in the `/logs` dev page; frontend `console.error` also appears; the ring buffer caps at 1000.
6. **Multi-window:** Opening "About" from the sidebar creates a second Tauri window routed to `/about`; `window_list()` returns both; closing it updates the list.
7. **Theme:** Light/dark toggle persists across restarts (localStorage via Zustand).
8. **Errors:** Calling an unknown module via `module_ensure_active('nope')` returns an `AppError::SubsystemNotFound` that surfaces as a Mantine notification on the frontend.
9. **Module slot:** `useModules()` returns `[]` without error; the generated `ModuleInfo`/`ModuleStatus` TS types compile.
10. **Android:** `pnpm tauri android build --debug` produces an APK without errors (functionality on mobile not validated beyond launch).
11. **Lint/tests:** `pnpm lint`, `cargo clippy -- -D warnings`, `pnpm test` (Vitest smoke test renders AppShell), `cargo test` (DB migration + auth unit tests) all pass.

Once all 11 pass, Sub-project #1 is complete; Sub-project #2 (module system core) begins in a new spec/plan cycle.

