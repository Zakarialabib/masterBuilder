# Master — the modular app BUILDER

> Master is a **builder app** for shipping business apps (CRM, signage, invoicing, ERP,
> automation, …) from a manifest-driven module system. You scaffold a suite, import or
> discover modules, and compose better versions of proven patterns — then flip a
> **dev-mode toggle** to hide all the builder "secret sauce" and show your users only
> the finished app.
>
> **Scope note:** Master is the _product_. The earlier "port this kernel into
> Simple-Signage / smeMaster" idea is dropped. The sibling repos on this machine
> (`C:/laragon/www/Simple-Signage`, `C:/laragon/www/smeMaster`) are **read-only
> reference** for component patterns — never copied in. See `docs/DECISIONS.md` §51.

---

## Quick Start (for an indie hacker)

```powershell
# 1. Frontend
npm install
npm run dev            # Vite dev server (React 19 + Tailwind 4)

# 2. Backend (Tauri v2 Rust host) — only needed for real IPC/SQLite
cd src-tauri
cargo run dev

# 3. Verification gate (run before you commit anything)
npx tsc --noEmit      # 0 errors
npx vitest run        # 90 tests / 23 files
npx vite build        # must succeed (run it backgrounded — it's ~20s)
cd src-tauri && cargo test   # 28 Rust tests (14 integration + 14 SDK)
```

> Tip: `npm run lint` is `eslint --max-warnings=0`. Two **pre-existing** warnings
> live in files you didn't touch (`Dashboard.tsx`, `DatabaseStudio.tsx`) — they are
> out of scope; don't chase them. Verify _your_ file with `npx eslint <yourfile>`.

---

## Where do I start reading?

| You want to…                                          | Read this                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Understand the architecture**                       | [ARCHITECTURE.md](./ARCHITECTURE.md) — three-layer model, boot sequence                                 |
| **See what's done & what's next (the live ledger)**   | [ROADMAP.md](./ROADMAP.md) + [DECISIONS.md](./DECISIONS.md) (§47–§51 are the current frontier)          |
| **Build / extend the app**                            | [DEVELOPER-GUIDE.md](./DEVELOPER-GUIDE.md) — IPC contract, gotchas                                      |
| **Add or compose a module**                           | [modules/module-system.md](./modules/module-system.md) + [NAMING-CONVENTION.md](./NAMING-CONVENTION.md) |
| **Run multi-agent sessions (our orchestration loop)** | [AGENTS.md](./AGENTS.md) — roles, file-ownership map, verification gate                                 |
| **See decisions + rationale**                         | [DECISIONS.md](./DECISIONS.md) — numbered ADRs                                                          |
| **Browse UI primitives**                              | [COMPONENTS.md](./COMPONENTS.md)                                                                        |
| **Contribute**                                        | [CONTRIBUTING.md](./CONTRIBUTING.md)                                                                    |

> The `docs/platform/*` folder (convergence / sdk / monetization / …) is **SUPERSEDED
> history** — it described the dropped "portable kernel" thesis. Read it only for context.

---

## Project Layout

```
master/
├── src/                     # React 19 + TypeScript frontend
│   ├── routes/              # One file per page (Dashboard, Modules, Catalog, ModulePage, CrudBuilder, …)
│   ├── components/          # ui/ (primitives), shell/, data/, modules/, theme/, docs/
│   ├── hooks/              # useHealth, useModules, useDatabase, useAutomation, useModels, useLicense
│   ├── stores/             # Zustand: ui (incl. devMode), session, notifications
│   ├── bindings/internal.ts  # ← The IPC contract (hand-maintained TS wrappers + browser mocks)
│   └── styles/globals.css   # Design tokens (CSS vars) + liquid-glass --glass-* tokens
├── src-tauri/               # Tauri v2 Rust host
│   └── src/
│       ├── ipc/mod.rs      # ← All #[tauri::command] functions
│       ├── db/             # SQLite via sqlx (dynamic DDL + migrations)
│       ├── auth/           # Auth provider + sessions
│       ├── modules/        # Module registry / lifecycle / capability gate
│       └── automation/     # Event bus, rules, webhooks
├── crates/modules/         # Tauri-free reusable SDK (Module trait, ModuleManifest, EventBus)
├── module-manifests/       # 62 JSON module manifests (crm.json, display.json, …)
└── docs/                   # ← You are here
```

---

## ✅ What's DONE (verified, pushed to `origin/dev`)

**Core platform**

- [x] **Manifest-driven runtime** — `crates/modules` SDK scans `module-manifests/`,
      starts modules in **topological order** (deps first), enforces a capability
      gate + Ed25519 **manifest signing** (dev keyring out-of-box).
- [x] **Dynamic database** — strict identifier allowlist, `db_query`/`db_insert`/
      dynamic `create_table`/`drop_column`/`provision_schema`.
- [x] **Dynamic Model engine** — one `ModelDef` → table + CRUD form + query API +
      permission hook (`src-tauri/src/models/mod.rs`, `ModelBuilder.tsx`).
- [x] **RBAC (enforced)** — `require_feature("module:control")` guards
      `module_start`/`stop`/`restart`; `Roles.tsx` UI; actor resolution + superuser
      fallback in Rust.
- [x] **Automation engine** — trigger event → typed actions (emit / webhook /
      db_insert / module_request); non-blocking webhook delivery; event log.
- [x] **Remote catalog + marketplace** — `catalog_fetch` (URL install) + local
      `Catalog.tsx` + `ImportDropzone.tsx`.

**UX spine (award-class, cross-wired)**

- [x] **Four interdependent surfaces**: `ModulePage` (hub) · `Config` (aggregator) ·
      `Theming` (token layer) · `CrudBuilder` (table editor) — all deep-link to each other.
- [x] **Liquid-glass theming** — `--glass-*` tokens + `Glass` primitive + dialable
      `glassIntensity`; applied across desktop (sidebar/topbar/palette/modal), app
      (ModulePage/Config/Catalog), and Crud.
- [x] **Observability** — `log_stats` IPC + Dashboard "recent errors" card.

**The Builder-app pivot (§51 — the current north star)**

- [x] **Dev-mode gate** — `useUi().devMode` (persisted) + `AppShell` filters
      dev-only nav when OFF; topbar **Builder toggle** + "ON" badge. End-users see
      only Dashboard + active module pages; the builder is hidden.
- [x] **Onboarding** — `src/components/modules/SetupWizard.tsx` (5 steps) scaffolds a suite, ensures dev
      mode ON, lands you in `/modules` (builder hub).
- [x] **Scaffold** — per-module + bulk "Scaffold" in `Modules.tsx`/`ModuleCard.tsx`
      (provisions runtime via `moduleStart`, then opens the module's builder page).
- [x] **Discover / Import** — master-class `Catalog.tsx` + `ImportDropzone.tsx`
      with **Ed25519 signed/unsigned badges**; "Open in builder" after install.
- [x] **Manifest authoring** — `ModulePage.tsx`: Scaffold action + a **writable
      `ModuleBuilderModal`** (create/edit manifest, `config_fields` repeatable editor,
      zod-validated before `moduleUpdateManifest`), plus a **read-only component-library**
      referencing proven patterns from Simple-Signage/smeMaster (no code copied).

**Schema-driven builder core (§54–§56)**

- [x] **Laravel-inspired core** — typed `bus.ts` (strict against `MasterEventMap`),
      `defineModel` / `useModel` validated CRUD over `ipc.db*`, `useBus` hooks, zod
      `manifest.ts`, and an artisan-like `npm run make` generator
      (`make:module|model|event|table|page|component`).
- [x] **Schema-driven forms** — `validation.ts` `FieldSchema`/`FieldType` (incl. `repeatable`)
      powers `ValidatedForm` / `ValidatedField` / `ModuleRecordForm`; used by every module page + the Settings ModulesPanel. Invoices use `repeatable` for line items.
- [x] **CrudBuilder table structure** — New Table modal + table-structure panel (add/drop
      column, drop table) on top of the dynamic DB engine.

**Tests / CI**

- [x] `vitest` **90/90** (23 files) · `cargo test` **28** · `tsc` 0 · `vite build` ok.
- [x] GitHub Actions: `ci.yml` runs tsc + vitest + lint on PRs.

---

## ⏳ What's NOT done yet (the frontier)

**Builder completeness**

- [ ] **Live component-library import** — the reference panel lists sibling blueprints
      (read-only). Composing them into a real module still means hand-writing the
      manifest + component.
- [ ] **Scaffold from a blank/empty suite** beyond the 3 seeded suites (crm / signage /
      blank).
- [ ] **First-run onboarding polish** — the wizard is functional but could surface a
      "what you can build" gallery.

**Security / multi-tenancy**

- [ ] **Spread `require_feature` to ALL IPC** (currently only `module_start/stop/
restart` are gated). `db_query`, `catalog_install`, etc. are open.
- [ ] **Real user directory / workspaces** — non-admin actors still resolve to the
      superuser fallback; no per-tenant isolation yet.
- [ ] **Manifest signing enforcement default** — `enforce_manifest_signing` is opt-in
      (default off so legacy unsigned manifests keep loading).

**Runtime / scale**

- [ ] **Full remote registry** — `catalog_fetch` exists (single-URL fetch works);
      versioning/update/diff/private registry not yet done.
- [ ] **Sidecar transport** — `ModuleTransport` exists but only `Embedded` is wired;
      sidecar (separate binary over stdio) is unproven in this repo.
- [ ] **Mobile / PWA parity** — responsive sidebar shipped; native menu/gesture + PWA
      install not done.

**Docs / DX**

- [ ] **i18n** — only a partial harness exists (some surfaces still English-only).
- [ ] **a11y pass** — focus/reduced-motion done; color-contrast + screen-reader audit
      remaining.
- [ ] `BlockEditor` is owned/iterated by the user directly (not in the automated batches).

---

## How to continue (the loop)

1. **Pick a frontier item above** (or one from `docs/ROADMAP.md` "Next").
2. **Read the source first** — `docs/AGENTS.md` §3 maps every file to an owner.
   Don't edit single-owner files (`src/bindings/internal.ts`, `src/hooks/*`,
   `src/stores/*`, `src-tauri/src/ipc/mod.rs`, `crates/modules/src/*`) from a leaf
   without the orchestrator's serialized Rust/single-owner agent.
3. **Run the gate** after every change: `tsc` + `vitest` + `vite build` (background) +
   `cargo test` (if Rust). Commit in **verified chunks** to `dev`.
4. **Keep docs honest** — when you ship, update `ROADMAP.md`/`DECISIONS.md`/`INDEX.md`
   markers (see `docs/AGENTS.md` §6). Doc drift is a defect here.
5. **Don't port from siblings** — read Simple-Signage/smeMaster for patterns only.

---

## License

MIT (see `LICENSE` in project root).
