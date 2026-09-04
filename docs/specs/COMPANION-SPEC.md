# Companion Spec — signagemaster-companion (Mobile Fleet Client)

> **Status:** `next` — Gate 1 docs consolidation (G1 done when this file + wireframe exist, `tsc 0`)
> **Parent gate spec:** [`12-mobile-companion.md`](./12-mobile-companion.md) §5 Gate 1
> **Grill:** 13 decisions locked 2026-09-04 (standalone repo `signagemaster-companion`, `com.signagemaster.companion`, thin fleet client, adaptive APK/AAB, Tauri Android + React 19, submodule isolation, license+QR pairing `POST /api/v1/tenants/bind`, FCM+RBAC, offline cache 5 m/24 h, `report.md` extraction)
> **Source docs merged (G1):** `C:/Users/user/Desktop/projects/signsync/reports/report.md` (508 lines, §§1–2,4,8) (archived: signsync) + `module-manifests/mobile.json`
> **Manifest pointer:** `module-manifests/mobile.json` remains a **stub/pointer only** — no logic. Its `config_fields`/`feature_flags` are gated by this spec and implemented in the standalone companion repo (G2+). See §5 and manifest note at bottom.

---

## 1. Goals / Non-goals

### Goals

- Ship a **thin fleet client** that lets **one tenant (license key) → many desktop `Master` player instances → one phone/tablet controls all** without touching the desktop build.
- Provide fleet **observe / monitor / control** from Android: fleet grid, device detail + snapshot, alerts/push inbox, emergency override, pairing/settings.
- Single **adaptive APK/AAB** (`com.signagemaster.companion`) — phone single-column, tablet two-pane — via `WindowSizeClass` media queries.
- Cloud-first management with **LAN fallback** and offline resilience (SQLite last-known + staleness semantics).
- Tenant auth via **license key + QR `pending_pairing_code` → `POST /api/v1/tenants/bind` → JWT**; FCM push + SaaS RBAC.

### Non-goals (locked — v2+)

- Full **media engine** on Android, offline playlist playback, hardware-accelerated video-wall rendering.
- Tablet **POS / kiosk ordering / wayfinding** (report.md §§3–4 interactive catalog, QR ordering, wayfinding) — deferred to v2 (`COMPANION-SPEC.md` Appx B roadmap).
- Desktop `src-tauri` refactor, TV **kiosk lock-task** (`report.md §1.4`), WASM/frontend-only plugin bundles, porting `Simple-Signage`/`smeMaster` code (`DECISIONS §51`).

> Thin client **IN**, media engine **OUT** — companion never renders signage playlists locally; it commands the fleet via SaaS queue + LAN agent.

---

## 2. Roles — Adaptive UI (one artifact, two form factors)

| Form factor | Layout | Interaction |
|-------------|--------|-------------|
| **Phone** (< 768 px) | Single-column: fleet grid → push to device detail | Thumb-reach, bottom nav, 44 px+ targets |
| **Tablet** (≥ 768 px) | **Two-pane**: fleet list (left ~380 px) + detail/preview/controls (right flex) | +30 % larger touch targets, persistent detail pane, no push needed |

Adaptive rule: CSS `WindowSizeClass` media query at **768 px** (see wireframe). No separate tablet APK — same `com.signagemaster.companion` binary, responsive CSS only.

**5 screens** (spec §4, wireframe `docs/wireframes/companion-v1.html`):

1. **Fleet overview** — grid of `FleetDevice` cards with status dot (online/offline/stale), staleness badge (`fresh` < 5 m, `stale` 5 m–24 h, `purged` > 24 h), last heartbeat.
2. **Device detail + snapshot + controls** — live snapshot placeholder, `play`/`stop`/`reboot` actions (reboot = queued, requires online + RBAC), health stats.
3. **Alerts / push inbox** — FCM + SaaS `fleet.alert` / `device.status` stream, offline banner.
4. **Emergency override banner** — typed **`CONFIRM`** gate, audit log, RBAC `owner`/`admin` only, requires online confirm.
5. **Pairing / settings + license entry** — license key input, QR scan placeholder, `pending_pairing_code` → `POST /api/v1/tenants/bind`, deeplink `https://signagemaster.app/pair?c=...` fallback, push token display.

---

## 3. Wireframes

- **File:** [`../wireframes/companion-v1.html`](../wireframes/companion-v1.html) — **single-file HTML, no external deps**, renders in any plain browser via `file://` or `::preview` directive.
- **Responsive:** phone `<768px` single-col, tablet `≥768px` two-pane (`@media (min-width:768px)`).
- **Theme vars:** inline CSS `--foreground`, `--accent`, `--background`, `--muted`, `--border` (matches `docs/platform/theming.md` tokens).
- **Preview:** one file, no build — open directly; nav tabs switch the 5 screens via `:target` + JS fallback.

> Wireframe is the **design contract** for G2 React implementation (`signagemaster-companion/src/`).

---

## 4. Sync protocol

### 4.1 Cloud-first + LAN fallback

```
Phone: license login → POST /api/v1/auth/tenant {license} → JWT
QR alt: Desktop shows pairingCode (agent :9090, protocol::PairingRequest)
  Scan (unauth) → save pending_pairing_code → Register/Login → POST /api/v1/tenants/bind {license, pairingCode} → JWT refresh
Deeplink fallback: https://signagemaster.app/pair?c=... (if app not installed)
LAN fallback: same WiFi → http://desktop.local:9090 direct (agent)
Action path: POST /api/v1/fleet/:id/reboot → SaaS queue → agent polls (signagemaster-ops — archived: signsync-ops — /protocol AgentRequest/Response); fallback http://desktop:9090
Fleet read: GET /fleet/devices (JWT) → FleetDevice[]
Push: FCM token → mobile_push_token + POST /api/v1/push/send
```

- **Cloud-first:** companion talks to SaaS (`signagemaster-ops` — archived: signsync-ops — `api/src/routes/fleet.ts`) via `JWT` for all fleet reads/actions/push. Enables remote management across locations.
- **LAN fallback:** when phone + desktop share WiFi, companion can hit `http://desktop.local:9090` (agent) directly — mirrors `report.md §2.1` hybrid sync model (cloud for remote, local for resilience).

### 4.2 Time sync (NTP + P2P §2.1)

- Fleet schedule coherence requires **NTP** — devices sync to router/local NTP (report.md §2.1, signageOS/OptiSigns pattern). Without ms-level clock sync, dayparting/video-wall transitions drift.
- **P2P local sync** (report.md §2.1, signageOS `P2PSynchronizer` UDP 60537/TCP 60538, ~30 kbps/4 displays) is **TV↔TV** concern, not phone↔TV; companion does not participate in frame-accurate sync but must display staleness correctly when clocks drift.

### 4.3 SQLite offline cache (5 m / 24 h)

| Rule | Value | Source |
|------|-------|--------|
| `stale_after` | **5 minutes** | `signagemaster-ops` (archived: signsync-ops) `api/` cache + report.md §2.1 / §8.4 |
| `delete_after` | **24 hours** (purge) | same |
| `sweep_interval` | **10 minutes** | same |
| Storage | **SQLite** last-known `FleetDevice` + `HealthStatus` | Tauri `plugin-sql` / `SQLite` |

- UI: **never fake green** — offline banner, staleness badge on every card. Fresh (< 5 m) = green, stale (5 m–24 h) = amber badge, purged (> 24 h) = grey/removed.
- Actions while offline are **queued** with exponential backoff; override requires **online confirm**.

### 4.4 Queued reboot / override semantics

- `POST /api/v1/fleet/:id/reboot` enqueues in SaaS; agent (`signagemaster-ops` — archived: signsync-ops — `/protocol` `AgentRequest::Reboot`) polls and executes. Companion shows `queued` → `acknowledged` → `completed`/`failed`.
- **Emergency override** (banner): `owner`/`admin` only (SaaS `rbac_check`), requires typing **`CONFIRM`**, audited, **online-only** — offline attempts are blocked with banner.
- RBAC matrix: `read` (fleet/health/snapshots) = all tenant members; `write` (reboot/override/deploy) = `owner`/`admin`.

### 4.5 Events

- `device.status`, `fleet.alert`, `pairing.request` via `protocol/` `AgentRequest`/`Response` + FCM push (`report.md §4.3`, `MediaSignage Mobile Controller` pattern).

---

## 5. Build infra summary

| Item | Value |
|------|-------|
| **Standalone repo** | `C:/laragon/www/signagemaster-companion` (MSYS `/c/laragon/www/signagemaster-companion`) — **not** in `masterbuilder` |
| **Identifier** | `com.signagemaster.companion` (`src-tauri/tauri.conf.json` `identifier`) |
| **Stack** | Tauri v2 + React 19 + Vite + Rust + SQLite |
| **Artifacts** | `app-debug.apk` (debug, `adb install`) + `app-release.aab` (release, Play) under `gen/android/app/build/outputs/` |
| **Play tracks** | **internal** → **closed** → **production** (G3 ships internal only) |
| **Signing** | `.keystore/companion.jks` (gitignored), `src-tauri/gen/android/app/build.gradle` `signingConfig` |
| **Android gating** | `target.'cfg(windows)'.dependencies` for `windows`-crate, `rustls-tls` only (no `native-tls`), `cargo tree --target aarch64-linux-android -i windows-future@0.3.2` → `nothing to print` |
| **Dep isolation** | Consumes `masterbuilder/crates/modules` + `protocol/` via **pinned git submodule tag** — no `masterbuilder` `Cargo.toml` edit |
| **Gen** | `npx tauri android init` creates `gen/android/`; verify `find gen -name "*.apk" -o -name "*.aab"` |

See `tauri-android-cross-compile` skill for Windows gating, `cargo tree` diagnose, clean-restart, `TMP`/`TEMP` → repo-local `android-tmp` for `LNK1104`.

---

## Appendix A — Extracted tech (source: `report.md` + `mobile.json`)

> **Extraction source (read-only this gate):** `C:/Users/user/Desktop/projects/signsync/reports/report.md` (508 lines) (archived: signsync). This appendix is the **single source** after G1; parent will archive/delete `report.md` after verification. Do **not** delete it in G1.

### A.1 Three-pillar device model (report.md §1.1)

> Industry standard: **TV 55 %** (kiosk playback) / **Tablet 30 %** (interactive touchpoint) / **Mobile 15 %** (management/command center). Companion is the **mobile pillar** — `report.md §1.1 ll.17-19`, `§1.2 ll.29-39`.

- **TV** = wall-mounted, 24/7, kiosk-locked, no touch — see A.3.
- **Tablet** = countertop, touch catalogs / QR ordering / wayfinding / lead capture — report.md §§1.3, 3.1–3.4 (interactive product catalogs, QR ordering +30 % revenue/table, wayfinding, check-in).
- **Mobile** = always-connected command center: adjust content, reboot screens, snapshots, health — OptiSigns Admin + MediaSignage Mobile Controller (`report.md §1.2 ll.27-28`, `§4.3 ll.194-213`). Smallest deployment share but highest operational leverage.

**Mobile sub-roles:** phone = single-col fleet grid → detail push; tablet = 2-pane fleet+preview (spec §4, Appx wireframe).

### A.2 Sync patterns (report.md §2.1)

Three patterns surveyed (`report.md ll.67-80`):

| Pattern | Mechanism | When |
|---------|-----------|------|
| **Peer-to-peer local** | UDP broadcast discovery, timing leader, latency-compensated start (`signageOS P2PSynchronizer v11.1.0`, UDP 60537/TCP 60538, ~30 kbps/4 displays) | Same subnet, video-wall / ambient audio |
| **Cloud-first** | WebSocket/MQTT to CMS, server pushes to players (OptiSigns, Kitcast) | Remote management, multi-location |
| **Hybrid** | Cloud when online + local cache/P2P when offline | **SME default** — internet-unreliable venues |

- **NTP** is the foundation (`report.md §2.1 ll.79-80`, NoviSign): local NTP (router/Raspberry Pi `ntpd`) for ms sync; without it, displays drift hours/days.
- **Local discovery:** mDNS `_signagemaster._tcp` (archived: `_signsync._tcp`) + QR pairing (`report.md §5.1 ll.219-226`) — companion implements both; Kitcast/Yodeck precedent.
- **Offline-first** (`report.md §5.3 ll.241-254`): local-first SQLite, CRDT/OT/event-sourcing for conflict, optimistic updates, delta sync (hash-based file dedup), graceful degradation (full → limited → offline banner).

*Companion mapping:* cloud-first for fleet control (SaaS), LAN fallback for same-WiFi, SQLite 5 m/24 h cache (see §4.3), queued actions.

### A.3 Kiosk model (report.md §1.4)

> `report.md §1.4 ll.54-64`, `§4.1 ll.169-181` — **TV concern, not companion**, but companion must understand fleet health in kiosk context.

- **OS level:** Android Enterprise dedicated device (COSU), MDM as device policy controller, `lock task mode` (only MDM can release), custom launcher.
- **App level:** `BOOT_COMPLETED` receiver, watchdog relaunch, scheduled 3 AM reboot; `pm set-home-activity`, `immersive.full=*`, `screen_off_timeout`.
- **Quirks:** Android TV home-button, Fully Kiosk Browser notes, ADB provisioning.
- **Companion touchpoint:** device detail shows kiosk/lock-task status; reboot action triggers via queue (not direct kiosk API).

### A.4 Roadmap extraction (report.md §8.2–8.3)

> `report.md ll.362-380` — **Tablet roadmap is v2** for companion; mobile management roll-out informs companion phases.

**Tablet interactive roadmap (report.md §8.2):**

| Phase | Features | Timeline | Dependencies |
|-------|----------|----------|--------------|
| 1 MVP | QR display, basic catalog, touch nav | 4–6 w | Product API |
| 2 | Full ordering + POS + payments | 6–8 w | POS SDK |
| 3 | Wayfinding / indoor maps | 8–10 w | CAD/BIM |
| 4 | Lead capture / feedback / loyalty | 4–6 w | CRM/email |
| 5 | AI recommendations / personalization | 6–8 w | ML data |

**Mobile management roll-out (report.md §8.3 ll.371-379):**

- **Launch (G2 companion):** device dashboard, remote reboot, schedule viewing, emergency override, offline alerts — **this spec's 5 screens**.
- **Month 2:** template creation, drag-drop scheduling, media library.
- **Month 4:** engagement metrics, QR analytics, sales attribution, A/B.
- **Month 6:** SMEMaster data-sync controls, social feed config, email campaign sync, POS.

*Companion G1–G4 implements Launch slice only.*

---

## Appendix B — Manifest pointer (`module-manifests/mobile.json`)

> `mobile.json` keys (verified 2026-09-04): `mobile_enabled` (bool, default false), `mobile_heartbeat_interval` (number, 30 s), `mobile_remote_reboot_enabled` (bool), `mobile_push_token` (SecretType). `feature_flags`: `enable_mobile_companion`, `enable_push`, `enable_remote_reboot`. `dependencies`: `device` + `db` required, `network`/`notifications` optional. `suites: [signage, sme]`.

- In **masterbuilder desktop**, `mobile` remains **optional, disabled by default** — it is a backend stub. Enabling it does not ship Android code.
- The **companion standalone repo** reads the same tenant/license and `mobile_push_token` via SaaS, not via desktop IPC.
- Spec authority: this file (`COMPANION-SPEC.md`) + `12-mobile-companion.md` Gates 1–5; `mobile.json` is not authoritative for pairing/push/sync — see §4–5 above.

---

## Verification (G1)

```bash
# Desktop must stay green
npx tsc --noEmit                # 0 errors
npx vitest run                  # 96/96 (before) — 90/23 on current branch per ROADMAP
npx vite build                  # ok
cargo check --workspace         # 0 (if Rust touched — not in G1)
# Docs
ls docs/specs/COMPANION-SPEC.md docs/wireframes/companion-v1.html  # both exist
# Fence (must be untouched in G1)
git diff --stat | grep -E "src-tauri/src/ipc|src/bindings/internal|crates/modules|Cargo.toml"  # empty
```

**Gate 1 done when:** this file (§§1–5 + Appx A/B with citations) + `docs/wireframes/companion-v1.html` (5 screens, responsive) exist, `mobile.json` comment points here (pointer note above suffices), `report.md` **not deleted** in this gate (parent archives after verification), `tsc 0`.

---

## References

- `docs/specs/12-mobile-companion.md` (gate spec, G1 §5 checklist)
- `docs/specs/_TEMPLATE.md` (spec shape)
- `module-manifests/mobile.json` (stub, `feature_flags` + `config_fields`)
- `C:/Users/user/Desktop/projects/signsync/reports/report.md` §§1.1–1.4, 2.1, 4.1, 8.2–8.3 (archived: signsync) (extraction source — cited inline)
- `C:/Users/user/AppData/Local/hermes/skills/tauri-android-cross-compile/SKILL.md` (G2–G3 gating)
- `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` §51, `docs/INDEX.md`, `docs/ROADMAP.md`
- `C:/laragon/www/signsync-ops` (archived: signsync) (`api/` cache 5 m/24 h, `protocol/` `AgentRequest`/`Response`)
