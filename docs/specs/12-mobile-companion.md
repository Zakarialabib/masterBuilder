# Spec — Mobile Companion Standalone (signagemaster-companion)

> **Status:** `next` (Gate 0 — spec only, zero code)
> **Author:** Hermes (grill-me + spec-gated-delegation-loop, 2026-09-04)
> **Repo:** `C:/laragon/www/masterbuilder` (MSYS: `/c/laragon/www/masterbuilder`)
> **Grill decisions:** 13 decisions locked 2026-09-04 (standalone repo, thin fleet client, single spec, adaptive APK/AAB, Tauri Android, submodule isolation, license+QR auth, 5-screen wireframes, FCM+RBAC, offline cache, report.md extraction)
> **Source docs merged:** `C:/Users/user/Desktop/projects/signsync/reports/report.md` (508 lines, §1-2,4,8) (archived: signsync), `module-manifests/mobile.json`, `signagemaster-ops` (archived: signsync-ops) cache/fleet notes, `tauri-android-cross-compile` skill
> **Agent reading list (READ FIRST, in order):** `docs/specs/12-mobile-companion.md` (this file, active gate section) → `docs/specs/_TEMPLATE.md` → `module-manifests/mobile.json` → `C:/Users/user/Desktop/projects/signsync/reports/report.md` §1-2,4,8 (archived: signsync) → `C:/Users/user/AppData/Local/hermes/skills/tauri-android-cross-compile/SKILL.md` → `docs/ARCHITECTURE.md` → `docs/DECISIONS.md` §51, §57-61 → `docs/INDEX.md` + `docs/ROADMAP.md`

---

## 1. Overview

- **One-line purpose:** Ship a standalone Android companion app (`signagemaster-companion`, `com.signagemaster.companion`) that observes/monitors/controls a tenant's fleet of desktop `Master` player instances without touching the desktop build.
- **Why it exists:** MEMORY fleet model: `one tenant (license key) → many desktop players → one phone controls all`. Current `mobile.json` is a backend stub, `reports/report.md` describes phone=command center / tablet=interactive / TV=player and sync patterns but lives outside the repo; no Android source exists (`grep -rn companion|android` finds only manifests/docs). Modularity (SDK `crates/modules` + `protocol/`) makes a separate repo safe; consolidated spec + wireframes + APK/AAB infra are needed to reach Play internal testing.
- **Layer:** sdk + module + dx + mobile (new repo `C:/laragon/www/signagemaster-companion`, spec lives in masterbuilder as the source of truth).

## 2. Scope

**In scope**
- Consolidate all mobile/tablet/android companion docs into single `docs/specs/COMPANION-SPEC.md`-style content inside this spec + `docs/wireframes/companion-v1.html` (5 screens, single-file HTML).
- Create standalone repo `signagemaster-companion` (Tauri v2 + React 19 + Vite + Rust), `com.signagemaster.companion`, adaptive phone+tablet layout, consuming `crates/modules` + `protocol/` via pinned dep.
- Android build infra: `tauri android init`, `cargo tree --target aarch64-linux-android` clean, keystore + `signingConfig`, debug APK + release AAB, Play internal → closed → production tracks.
- Tenant auth + pairing contract: license key entry + QR `pending_pairing_code` → `POST /api/v1/tenants/bind` → JWT → `GET /fleet/devices`; deeplink `https://signagemaster.app/pair?c=...` fallback; Pro gate.
- Offline/cache semantics: SQLite last-known + staleness badge (5m stale / 24h purge, per `signagemaster-ops` (archived: signsync-ops) `api/` cache), queued actions with backoff, typed `CONFIRM` for override.
- Rename sweep `signsync` → `signagemaster` (or `signage`) (archived: signsync) and merge duplicate skills, per `[learn]` request.
- Delete `reports/report.md` after extraction (single source).

**Out of scope (locked)**
- Full media engine on Android, offline playlist playback, tablet POS/kiosk ordering/wayfinding (v2).
- Desktop `src-tauri` refactor, TV kiosk lock-task, desktop player changes.
- WASM/frontend-only plugin bundles, porting code from `Simple-Signage`/`smeMaster` (DECISIONS §51).
- Publishing to Play production in this spec (only internal testing gate).

## 3. Status & checklist (inventory — what ALREADY exists, code-verified 2026-09-04)

- [x] Backend stub — `C:/laragon/www/masterbuilder/module-manifests/mobile.json` (`mobile_enabled`, `mobile_heartbeat_interval:30`, `mobile_remote_reboot_enabled`, `mobile_push_token` (Secret), `enable_mobile_companion|enable_push|enable_remote_reboot`, deps `device`+`db` required)
- [x] Platform detection — `module-manifests/platform.json` (mobile/desktop detection, IPC)
- [x] Notifications — `module-manifests/notifications.json` (OS notifications)
- [x] SDK crate — `crates/modules/src/lib.rs` + `crates/modules/src/module.rs` (Module trait, ModuleTransport, EventBus, CapabilitySet, topo_order)
- [x] Sidecar example — `crates/sidecar-example/src/main.rs` (JSON-lines protocol, Ping/Pong)
- [x] Workspace — `Cargo.toml` (`members = ["src-tauri","crates/modules","crates/plugin-notes","crates/sidecar-example"]`), `reqwest` already `rustls-tls` only
- [x] Research report — `C:/Users/user/Desktop/projects/signsync/reports/report.md` (508 lines, 3-pillar §1.1, mobile §1.2, tablet §1.3, TV §1.4, sync §2.1, kiosk/wayfinding §4, roadmap §8.2-8.3) (archived: signsync)
- [x] Android skill — `C:/Users/user/AppData/Local/hermes/skills/tauri-android-cross-compile/SKILL.md` (windows gating, cargo tree diagnose, clean restart)
- [x] sign-sync ops cache pattern — `C:/laragon/www/signsync-ops` (archived: signsync) (Bun+Elysia :3001, cache SQLite 5m stale / 24h purge, agent :9090)
- [ ] Unified companion spec (this task G1)
- [ ] Wireframes HTML (G1)
- [ ] Standalone repo + Tauri Android scaffold (G2)
- [ ] Keystore/signed APK+AAB + Play assets (G3)
- [ ] SaaS pairing/push contract doc + enqueue semantics (G4)
- [ ] Rename + skill merge (G5)

## 4. Architecture & contract

### Fleet model (MEMORY, verified)
```
license key = tenant identity
Desktop boots → self-registers with SaaS (signagemaster-ops — archived: signsync-ops — api/protocol) → Fleet
Phone: license key login → POST /api/v1/auth/tenant → JWT → GET /fleet/devices
QR alternate: Desktop shows pairingCode (agent :9090, protocol::PairingRequest)
  Scan (unauth) → save pending_pairing_code → Register/Login → POST /api/v1/tenants/bind {license, pairingCode} → JWT refresh
Deeplink fallback: https://signagemaster.app/pair?c=... (if app not installed)
LAN fallback: same WiFi → http://desktop.local:9090 direct (agent)
```

### Companion repo layout (G2)
```
signagemaster-companion/
  src/ (React 19 + Vite, adaptive WindowSizeClass)
  src-tauri/ (Tauri v2, identifier com.signagemaster.companion)
    Cargo.toml (target.'cfg(windows)'.dependencies windows, rustls-tls only)
    capabilities/default.json (NO desktop-only perms, NO platforms key — skill §5)
  gen/android/ (after tauri android init)
  docs/wireframes/companion-v1.html (copied from masterbuilder)
  Crates dep: crates/modules via git submodule pinned tag; protocol/ via shared types
```

### Adaptive UI (G1)
- Phone: single-col fleet grid → device detail push
- Tablet: 2-pane (fleet left, preview/controls right), +30% larger touch targets
- 5 screens: (1) Fleet overview, (2) Device detail + snapshot + play/stop/reboot, (3) Alerts/push inbox, (4) Emergency override banner (typed CONFIRM), (5) Pairing/settings + license entry

### Sync & offline (G4)
- Cache: SQLite last-known, staleness badge; report `stale_after 5m, delete 24h, sweep 10m`
- Actions: `POST /api/v1/fleet/:id/reboot` → SaaS queue → agent polls (`signagemaster-ops` — archived: signsync-ops — `/protocol` AgentRequest/Response); fallback `http://desktop:9090`
- Offline banner, never fake green; override requires online confirm

### Push & RBAC (G4)
- FCM token → `mobile_push_token` + `POST /api/v1/push/send`
- Perms: read (fleet/health/snapshots) = all tenant members; write (reboot/override/deploy) = owner/admin via SaaS `rbac_check`; override → typed `CONFIRM` + audit log

### Android gating (skill, verify each gate)
- `cargo tree --target aarch64-linux-android -i windows-future@0.3.2` → `nothing to print`
- Validate signing: `com.signagemaster.companion`, `AAB` for Play, `APK` for `adb install`
- Gen: `npx tauri android init` after any `rm -rf gen/android`; verify `find gen -name "*.apk"/*.aab`

## 5. Todo (next) — gates

> No parallel gates touch same single-writer files. G1 docs-only. G2 companion repo (isolated). G3 build on G2. G4 SaaS contract (reads ops, writes companion spec appendix). G5 rename (repo-wide, serialize after G1-4).

- [ ] **Gate 1 — Docs consolidation + wireframes** — Owner files: `docs/specs/12-mobile-companion.md` (spec), `docs/specs/COMPANION-SPEC.md` (extracted single source, or §-merge into this file per index), `docs/wireframes/companion-v1.html`, `module-manifests/mobile.json` (pointer only, no logic), `docs/INDEX.md`, `docs/ROADMAP.md`, `C:/Users/user/Desktop/projects/signsync/reports/report.md` (archived: signsync) (delete after extract). Done when: `COMPANION-SPEC.md` exists with §1-5 + Appx (3-pillar + sync §2.1 + kiosk §1.4 + roadmap §8.2-8.3) + wireframe HTML linked, report.md deleted, mobile.json comment points to spec, tsc 0 (if touched).

- [ ] **Gate 2 — Standalone repo scaffold (Tauri Android)** — Repo path: `C:/laragon/www/signagemaster-companion` (MSYS `/c/laragon/www/signagemaster-companion`). Creates: `src/`, `src-tauri/tauri.conf.json` (`identifier com.signagemaster.companion`), `Cargo.toml` (windows-gated, rustls-only, no desktop perms in `capabilities/default.json`), `gen/android` after `tauri android init`, submodule dep to `masterbuilder/crates/modules`. Done when: `cargo check --workspace` (companion) 0, `cargo tree --target aarch64-linux-android -i windows-future` → nothing to print, `npx tauri android build --apk --target aarch64 --debug` produces `gen/android/app/build/outputs/apk/**/app-debug.apk` (or `find gen -name "*.apk"` non-empty).

- [ ] **Gate 3 — Signed artifacts + Play infra** — Keystore at `signagemaster-companion/.keystore/companion.jks` (gitignored), `src-tauri/gen/android/app/build.gradle` signingConfig, `scripts/build-android.mjs` (or `scripts/check-platform-parity.mjs` companion copy), `docs/specs/12-mobile-companion.md` § infra updated. Done when: `tauri android build --apk` (debug) + `tauri android build --aab --target aarch64` (release signed) both emit artifacts, `bundletool` valid, Play Console checklist doc'd (package, tracks internal→closed→prod, assets).

- [ ] **Gate 4 — SaaS pairing & push contract** — `signagemaster-companion/docs/API-PAIRING.md` (or companion spec §4), reference `C:/laragon/www/signsync-ops/protocol/` (archived: signsync) + `api/src/routes/fleet.ts` (verify), companion `src/lib/pairing.ts` types. Done when: documented `POST /api/v1/auth/register`, `POST /api/v1/auth/tenant`, `POST /api/v1/tenants/bind`, `GET /fleet/devices`, `POST /fleet/:id/reboot`, `POST /push/send`, offline queue semantics + RBAC matrix match spec.

- [ ] **Gate 5 — Rename `signsync`→`signagemaster` + skill merge** — Sweep `C:/laragon/www/masterbuilder` (docs, manifests, Cargo, SKILL.md not source), `C:/Users/user/AppData/Local/hermes/skills` (merge duplicates, deduplicate per `[learn]`). Keep SDK crates internal. Done when: `grep -rn signsync` (case-insensitive, excl. .git/target/node_modules) hits only archived refs with `TODO(archived)` comment, `cargo check --workspace` 0, `npx tsc --noEmit` 0.

## 6. Technical sheet

| Kind | Name | Notes |
|------|------|-------|
| Companion repo | `signagemaster-companion` | `C:/laragon/www/signagemaster-companion`, identifier `com.signagemaster.companion` |
| Spec | `12-mobile-companion.md` | `docs/specs/12-mobile-companion.md` (this file), indexed in `docs/INDEX.md` |
| Unified spec | `COMPANION-SPEC.md` | `docs/specs/COMPANION-SPEC.md` or merged § in 12-file — single source after G1 |
| Wireframe | `companion-v1.html` | `docs/wireframes/companion-v1.html` (single-file, 5 screens) |
| Mobile manifest | `mobile.json` | `module-manifests/mobile.json`, remains pointer, `suites:[signage,sme]` |
| IPC (SaaS) | `POST /api/v1/tenants/bind`, `GET /fleet/devices`, `POST /fleet/:id/reboot`, `POST /push/send` | SaaS `signagemaster-ops` (archived: signsync-ops) api |
| Config keys | `mobile_enabled`, `mobile_heartbeat_interval`, `mobile_remote_reboot_enabled`, `mobile_push_token` | `mobile.json` config_fields |
| Feature flags | `enable_mobile_companion`, `enable_push`, `enable_remote_reboot` | gating in spec §2.3 |
| Tables | none on companion (read SaaS), desktop `module_config` survives factory reset | — |
| Events | `device.status`, `fleet.alert`, `pairing.request` | via `protocol/` AgentRequest/Response |
| Rust types | `PairingRequest`, `DeviceStatus`, `FleetDevice`, `HealthStatus` | `protocol/` + SDK |
| Keystore | `companion.jks` | gitignored, `~/.keystore` or repo `.keystore/` |
| Artifacts | `app-debug.apk`, `app-release.aab` | `gen/android/app/build/outputs/` |
| Skills | merge duplicates under `hermes/skills` | per `[learn]` request |

## 7. Verification (run every gate)

```bash
# Master (desktop) must stay green
npx tsc --noEmit                # 0 errors
npx vitest run                  # 96/96 (setup.ts polyfills localStorage)
npx vite build                  # ok (background ~20s)
cargo check --workspace         # 0 errors
cargo test -p master-modules    # 23/23 incl. all_repo_manifests_parse
# Companion (after G2)
cargo tree --target aarch64-linux-android -i windows-future@0.3.2  # nothing to print
find gen -name "*.apk" -o -name "*.aab"  # at least one artifact after build
grep -RIn "windows" --include="Cargo.toml" crates/ src-tauri/  # all gated via target.'cfg(windows)'
# Docs
grep -RIn "signsync" --include="*.md" docs/ | grep -v "archived"  # only archived refs after G5 (archived: signsync)
```

## 8. References

- `docs/specs/_TEMPLATE.md` (spec shape)
- `module-manifests/mobile.json` (current stub)
- `C:/Users/user/Desktop/projects/signsync/reports/report.md` (archived: signsync) (source for G1 extract)
- `C:/Users/user/AppData/Local/hermes/skills/tauri-android-cross-compile/SKILL.md` (gate checks, clean restart)
- `docs/ARCHITECTURE.md` + `docs/DECISIONS.md` §51, §60-61
- `C:/laragon/www/signsync-ops/docs/` (archived: signsync) + `protocol/` (fleet API, cache 5m/24h)
- `docs/INDEX.md` + `docs/ROADMAP.md` + `docs/PLAN.md`
- `crates/modules/src/lib.rs` + `crates/modules/src/module.rs` (SDK)

## 9. Risk / ROI

| Gate | Risk | ROI | Order why |
|------|------|-----|-----------|
| G1 docs+wireframes | low (docs-only, disjoint files, no cargo) | high (unblocks all, single source, design aligned) | first — no code, maximal clarity |
| G2 repo scaffold | med (Android toolchain, MSYS TMP LNK1104, disk) | high (decoupled companion, desktop safe) | after spec, isolated repo so parallel-safe |
| G3 signed AAB/APK | med (keystore, Gradle signingConfig, Play tracks) | high (testable on device + internal track) | on top of G2 artifacts |
| G4 pairing/push contract | low-med (SaaS API may need ops change) | med (real fleet control) | after repo, so types have a home |
| G5 rename+skills | low (sweep + cargo/tsc) | med (debt removal, per learn) | last — touches many files, serialize |

## 10. Agent safeguards (per spec-gated-delegation-loop)

- SDK/bus/IPC single-writer: no gate edits `crates/modules/src/*` without serializing — but no gate here needs SDK edits (reuse only).
- Do NOT commit from subagents (`No git / do NOT commit`); parent verifies then commits one gate at a time.
- Env quirks: `search_files` fails on `/c/...` MSYS paths (IO 3) → use `terminal` grep; `node node_modules/.bin/*` shim crashes under git-bash → `cmd /c "node node_modules/<pkg>/<cli>.mjs ..."` or direct `node` path; `0xc0000139` cargo workaround if hit; MSYS TMP double-prefix `C:\c\...` → export `TMP/TEMP` to repo-local `android-tmp`; `APK_EXIT=0` ≠ artifact (always `find gen -name "*.apk"`).
- Fence: do NOT touch `src-tauri/src/ipc/mod.rs`, `src/bindings/internal.ts`, `crates/modules/src/*` in this spec (reuse only); sibling WIP fence: `docs/specs/11-plugin-architecture-evolution.md` is concurrent-sensitive — append-only to `INDEX.md`/`ROADMAP.md`.

