# Companion Pairing & Push Contract — SaaS ↔ Mobile ↔ Agent

> **Gate:** G4 — `12-mobile-companion.md` Gate 4 (SaaS pairing & push contract docs)
> **Parent spec:** [`COMPANION-SPEC.md`](./COMPANION-SPEC.md) §4 (Sync & offline) + `12-mobile-companion.md` §4
> **Ops source of truth:** `C:/laragon/www/signsync-ops` (archived: `signsync-ops`, to be renamed `signagemaster-ops`)
> **Manifest pointer:** `module-manifests/mobile.json` (`mobile_enabled`, `mobile_heartbeat_interval:30`, `mobile_remote_reboot_enabled`, `mobile_push_token` SecretType; `feature_flags: enable_mobile_companion|enable_push|enable_remote_reboot`)
> **Status:** contract doc — no code, parallel-safe with G2 linker fix (fence: does NOT edit `src-tauri/src/ipc/mod.rs`, `crates/modules/src/*`, `Cargo.toml`, companion `src-tauri/Cargo.toml`)

---

## 1. Purpose

This file is the **authoritative SaaS pairing & push contract** for the `signagemaster-companion` thin fleet client (`com.signagemaster.companion`). It freezes the HTTP endpoint shapes, JWT/RBAC rules, offline queue semantics, and staleness policy that both the SaaS (`signsync-ops`/`signagemaster-ops` `api/`) and the companion (`src/lib/pairing.ts`) must implement. `COMPANION-SPEC.md` §4 remains the product narrative; this file is the wire contract.

---

## 2. Endpoint matrix

Base URL (SaaS): `https://api.signagemaster.app` (dev: `http://localhost:3001` via `signsync-ops/api` Elysia `:3001`; prod secrets via `JWT_SECRET` env). All JSON, `Content-Type: application/json`. Auth header: `Authorization: Bearer <JWT>` except where marked `public`.

| # | Method | Path | Auth | Request body | Success 2xx | Error codes | Who calls | Notes |
|---|--------|------|------|--------------|-------------|-------------|-----------|-------|
| 1 | `POST` | `/api/v1/auth/register` | public | `{ email: string, password: string, display_name?: string }` | `201 { status:"ok", tenant_id, license_key: "SM-XXXXXXXX", message }` | `400 bad_request` (missing fields), `409 conflict` (email exists) | companion (pairing screen) | Creates tenant + seeds `licenses` row (`tier: basic`). Implementation: `C:/laragon/www/signsync-ops/api/src/routes/auth.ts` `.post('/register')`. License key format `SM-<8 hex upper>` — copy-paste or QR. |
| 2 | `POST` | `/api/v1/auth/tenant` | public (license) | `{ license: string }`  — alternative `{ license_key: string }` accepted | `200 { status:"ok", token: JWT, token_type:"Bearer", expires_in:604800 }` JWT payload `{ tenant_id, license_key, tier, role:"member" }` | `400 bad_request` (missing license), `404 not_found` (unknown license), `403 forbidden` (revoked/expired) | companion (license login) | **License key → JWT**. This is the companion's primary login (no email/password required after checkout). Server verifies `licenses.license_key` → mints 7-day JWT (`exp: 7d`, `JWT_SECRET`). Maps to current `POST /api/v1/auth/login` (email) + `POST /api/v1/license/activate` hardware flow — unified under `/auth/tenant` for companion. See also `C:/laragon/www/signsync-ops/api/src/routes/license.ts` for tier/hardware binding. |
| 3 | `POST` | `/api/v1/tenants/bind` | Bearer JWT (from #2 or QR pre-auth) | `{ license: string, pairingCode: string }` (`pairingCode` = 6-char `pending_pairing_code` shown on desktop agent `:9090`, also `https://signagemaster.app/pair?c=...` deeplink) | `200 { status:"ok", tenant_id, license_key, token: <refreshed JWT with role>, message:"Tenant bound" }` | `400 bad_request` (missing fields), `401 unauthorized` (bad JWT), `404 not_found` (pairingCode expired/invalid), `409 conflict` (code already consumed) | companion (QR scan → save `pending_pairing_code` → Register/Login → bind) | **QR pairing**. Flow: Desktop agent serves `protocol::PairingRequest` → displays `pairingCode` (TTL 10 min, single-use) on `http://desktop.local:9090`. Phone scans unauth → persists `pending_pairing_code` in local storage → after `#1` or `#2` → `POST /api/v1/tenants/bind` → SaaS validates code against `fleet_instances.pending_pairing_code` → links `tenant_id` ↔ `hardware_id` → re-issues JWT. Idempotent retry returns same JWT. Deeplink fallback `https://signagemaster.app/pair?c=<code>` opens Play Store if app missing. |
| 4 | `GET` | `/api/v1/fleet/devices` | Bearer JWT | — (query `?stale=true` includes stale; default fresh only) | `200 { status:"ok", tenant_id, license_tier, instances: FleetDevice[] }` — canonical shape: `instances[].{ instance_id, display_name, online:bool, last_seen: ISO8601, current_show, current_category, playing:bool, active_displays:number, license_tier, alerts: {level,source,message,timestamp}[] }` | `401 unauthorized` (bad JWT) | companion fleet grid | **Fleet read**. SaaS impl today: `GET /api/v1/fleet/overview` (`C:/laragon/www/signsync-ops/api/src/routes/fleet.ts` `.get('/overview')`) — contract canonicalizes to `GET /fleet/devices` (alias; SaaS should expose both, `/overview` kept for back-compat). `tenant_id` scoped via JWT; cross-tenant access returns `404` not `403` (no enumeration). Supports `If-Modified-Since` / `ETag` for polling efficiency. |
| 5 | `POST` | `/api/v1/fleet/:id/reboot` | Bearer JWT (RBAC write) | `{ confirm?: "CONFIRM", target_display?: number }` | `202 { status:"ok", command_id: uuid, state:"queued", message:"Reboot queued — agent will poll" }` then async `queued → acknowledged → completed|failed` via `GET /fleet/devices` poll + `fleet.alert` push | `401 unauthorized`, `403 forbidden` (RBAC, see §4), `404 not_found` (id not in tenant), `409 conflict` (already queued/debounced 30s), `423 locked` (device offline >24h purged) | companion device detail → Reboot button | **Queued action**. Enqueues in SaaS (`fleet_commands` or in-memory `wsTunnels` map) → desktop agent polls `GET :9090/status` or holds `ws://…/api/v1/fleet/ws/:instance_id` and executes `AgentRequest::Exec { cmd:"reboot" }` (see §3). Companion polls `GET /fleet/devices` for state transitions. Offline device → queued until reconnect or TTL 10 min then `failed`. Requires `online` + RBAC (see §4). LAN fallback: if same WiFi and SaaS unreachable, companion may `POST http://desktop.local:9090/exec { cmd:"reboot" }` directly (agent validates same `pairingCode` proof). |
| 6 | `POST` | `/api/v1/push/send` | Bearer JWT (server-to-server uses service key; companion only registers token) | Companion registers: `{ mobile_push_token: string, platform:"android", device_id?: string }`  — Server sends: `{ tenant_id, instance_id?, title, body, data?: { type:"fleet.alert"|"device.status"|"pairing.request", instance_id } }` | `200 { status:"ok", message_id }` (FCM) / `202 queued` if GCM retry | `400 bad_request` (missing token), `401 unauthorized`, `429 rate_limited` | companion (register) + SaaS (send) | **FCM push**. Companion obtains FCM token via Firebase SDK → stores as `mobile_push_token` (`module-manifests/mobile.json` `SecretType`, key `mobile_push_token`) and `POST /api/v1/push/send` self-registration (upsert per `device_id`). SaaS then fans out `fleet.alert` / `device.status` events via FCM; companion inbox (`Alerts / push inbox` screen) also polls `GET /fleet/devices` on resume. Token rotation: companion re-POSTs on `onTokenRefresh`. Unregister: `DELETE /api/v1/push/token/:id`. |
| 7 | _LAN fallback_ | `GET /status`, `POST /exec` | `pairingCode` proof (query `?pairingCode=…` or header `X-Pairing-Code`) | Agent-local: `POST /exec { cmd, args, cwd }` / `GET /status?service?` | Same `AgentResponse` shapes | `401 pairing required`, `503 agent offline` | companion (same WiFi) | **Agent direct** `http://desktop.local:9090` (Elysia agent, `signsync-ops/protocol` `AgentRequest`/`AgentResponse`). Used when SaaS unreachable or for low-latency snapshot. See §3. |

> **Alias note:** Current SaaS routes (`C:/laragon/www/signsync-ops/api/src/routes/fleet.ts`) expose `POST /api/v1/fleet/register` (desktop self-register), `POST /api/v1/fleet/heartbeat` (desktop heartbeat), `GET /api/v1/fleet/overview` (= §4 alias), `GET /api/v1/fleet/instances/:id`, `POST /api/v1/fleet/command` (generic relay), `ws /api/v1/fleet/ws/:instance_id` (tunnel). Companion contract §4/§5 are tenant-facing; desktop keeps `heartbeat`/`register`/`ws`. SaaS should add thin adapters: `GET /fleet/devices` → `GET /fleet/overview` and `POST /fleet/:id/reboot` → `POST /fleet/command { action:"reboot" }` for backwards compat.

### Sequence (happy path)

```
[Desktop] -- hardware boot --> POST /api/v1/fleet/register { hardware_id, license_key, display_name } --> SaaS { fleet_instances }
[Desktop] exposes http://desktop.local:9090  (AgentRequest/Response) and shows pairingCode (TTL 10m)
[Phone] license login: POST /api/v1/auth/tenant { license: "SM-XXXX" } --> JWT
  -- or --  QR scan (unauth) --> save pending_pairing_code --> POST /api/v1/auth/register --> then:
[Phone] POST /api/v1/tenants/bind { license, pairingCode } --> refreshed JWT (tenant bound)
[Phone] GET /fleet/devices (JWT) --> FleetDevice[]  (render grid with staleness badge)
[Phone] POST /fleet/:id/reboot (JWT, RBAC) --> 202 queued --> SaaS queue --> agent polls :9090 / ws tunnel --> AgentRequest::Exec { cmd:"reboot" } --> AgentResponse::Stream { done:true }
[Phone] polls GET /fleet/devices --> state acknowledged->completed; parallel FCM POST /push/send fans out fleet.alert
[Phone + Desktop same WiFi, SaaS down] --> POST http://desktop.local:9090/exec { cmd:"reboot" } (pairingCode proof) --> direct
```

Deeplink fallback when app not installed: `https://signagemaster.app/pair?c=<pairingCode>` → Play Store → install → on first launch reads `c` from intent → auto `POST /api/v1/tenants/bind`.

---

## 3. Offline queue semantics (SaaS queue → agent polls :9090)

**Source of staleness constants:** `C:/laragon/www/signsync-ops/api/src/lib/cache.ts` — `STALE_MS = 5*60*1000`, `EXPIRE_MS = 24*60*60*1000`, `startCacheSweep(10*60*1000)`; DB schema `C:/laragon/www/signsync-ops/api/src/lib/db.ts` (`fleet_instances`, `fleet_alerts`); agent protocol `C:/laragon/www/signsync-ops/protocol/src/lib.rs`.

### 3.1 Two queues

1. **SaaS queue (cloud):** `POST /fleet/:id/reboot` and `POST /fleet/command` enqueue a `fleet_commands` row `{ command_id, tenant_id, instance_id, action, payload, state:"queued", created_at, expires_at: now+10m }`. If desktop holds `ws://…/fleet/ws/:instance_id` (SaaS `wsTunnels` map in `fleet.ts`), SaaS relays instantly via `ws.send({ type:"command", command_id, action, payload, issued_by })`. Otherwise queued. Desktop agent polls `POST /exec` / `GET :9090/status` on heartbeat interval (`mobile_heartbeat_interval` default **30 s**, `module-manifests/mobile.json` `NumberType`) and drains its queue. SaaS returns `202 queued` in both cases — companion must not assume synchronous execution.

2. **Agent :9090 (LAN):** Rust agent (`protocol/src/lib.rs` `AgentRequest` enum — `Exec`, `PtyCreate`, `PtyInput`, `PtyResize`, `PtyClose`, `LogsSubscribe`, `LogsUnsubscribe`, `Status`, `SshExec`) listens on `:9090`. SaaS `agentExec()` / `live()` helpers call `POST /exec` or `GET /status` against this port. Companion LAN fallback hits same port directly with pairing proof, bypassing SaaS. Protocol handling: `AgentResponse` variants `Stream { id, stdout, stderr, done }`, `Error { code, message }`, `PtyData`, `PtyClosed`, `LogLine`, `StatusReport { services: ServiceStatus[] }`, `SshResult`, `Heartbeat`.

### 3.2 Companion offline cache (SQLite)

- **Storage:** Tauri `plugin-sql` / `SQLite` — tables `fleet_devices_cache { instance_id PK, tenant_id, value JSON (FleetDevice), updated_at INTEGER (ms) }` + `health_cache { instance_id, HealthStatus JSON, updated_at }`. Mirrors SaaS `cache.ts` bucket `fleet` but client-side.
- **Write:** every successful `GET /fleet/devices` does `cacheSet('fleet', instance_id, FleetDevice)` with `updated_at = Date.now()`.
- **Read:** on app start or when `fetch` fails (airplane mode, SaaS 5xx, timeout >5s), companion loads `cacheGetAll('fleet')` and renders last-known. Network banner: **"Offline — showing last-known"** (never fake green).
- **Staleness:** see §5. `cacheGet()` returns `{ value, stale: ageMs > STALE_MS, ageMs }`. Sweep: `cacheSweep()` deletes `updated_at < now - EXPIRE_MS` (24 h) every 10 min (`startCacheSweep`).
- **Queued actions while offline:** companion enqueues locally `pending_commands { command_id, instance_id, action, payload, enqueued_at, attempts, state:"pending" }` in same SQLite DB. On reconnect (reachability `online` event or next `GET /fleet/devices` success), it flushes FIFO with exponential backoff `1s, 2s, 4s, 8s … max 60s`, up to 5 retries; conflict (`409 already queued`) is swallowed as success. **Emergency override is NOT queueable** — offline override is blocked (see §4).

### 3.3 Failure modes

| Condition | Companion shows | Action allowed? | Recovery |
|-----------|----------------|-----------------|----------|
| SaaS 5xx / timeout, cache fresh (<5 m) | banner "Offline — showing last-known (Xm ago)" + green dots | reboot queued locally (will flush) | auto-flush on reconnect |
| SaaS down, cache stale (5 m–24 h) | amber `stale` badge per card | reboot queued locally (warns stale) | same, plus pull fresh on reconnect |
| Cache purged (>24 h) | grey `offline` / empty state "No data — connect to refresh" | reboot blocked ("Device data expired") | must `GET /fleet/devices` succeed first |
| Desktop `:9090` down, SaaS up | `queued` → `failed` after 10 m TTL with alert | retry via SaaS | desktop reboot / network fix |
| SaaS + LAN both down | offline banner | only queued + not override | reconnect either path |

---

## 4. RBAC matrix + override gate

RBAC is enforced **server-side** via SaaS `rbac_check(tenant_id, user_id, action)` (future `api/src/lib/rbac.ts`; today `fleet.ts` checks JWT `payload.tenant_id` + `role`). Companion mirrors the check client-side to disable buttons, but server is authoritative.

| Action | HTTP | Required role | `rbac_check` | Offline? | Extra gate | Audit log |
|--------|------|---------------|--------------|----------|------------|-----------|
| **Read** fleet/devices, health, snapshots, alerts | `GET /fleet/devices`, `GET /fleet/instances/:id`, `GET /fleet/overview` | `member` / `viewer` / `admin` / `owner` — **all tenant members** | `can_read(tenant_id, user_id)` — any valid JWT in tenant | yes (from SQLite cache) | none | read not logged |
| **Write** reboot, deploy, play/stop, command | `POST /fleet/:id/reboot`, `POST /fleet/command` | `owner` or `admin` only | `can_write(tenant_id, user_id)` — `role in ["owner","admin"]` → `403 forbidden` otherwise | queued (flush on reconnect) | debounced 30 s per device | `fleet_audit { command_id, tenant_id, actor, action, target, at, result }` |
| **Emergency override** (banner: full-fleet stop/reboot/deploy override) | `POST /fleet/command { action:"override" }` + UI banner | `owner` or `admin` only | `can_write` + `is_override_capable` | **blocked offline** — returns `423 locked` / UI shows "Override requires online confirm" | **must type `CONFIRM`** (case-sensitive, 7 chars) in dialog; mismatch → `400 bad_request "Type CONFIRM to override"`; success → audit log + FCM `fleet.alert` | `fleet_audit` with `confirm:true`, `auditChecks` in `api/src/lib/vps.ts` + `hardening.ts` pattern; immutable, retained 90 days |

### Override typed CONFIRM contract

```
Client: POST /api/v1/fleet/command { instance_id:"*", action:"override", payload:{ reason }, confirm:"CONFIRM" }
Server: if confirm !== "CONFIRM" → 400 { error:"bad_request", message:"Type CONFIRM to override" }
        if offline (no WebSocket and last_seen > STALE_MS) → 423 { error:"locked", message:"Override requires online confirm" }
        else → 202 queued + audit { actor, at: Date.now(), action:"override", confirm:"CONFIRM", result:"queued" }
FCM: POST /push/send { tenant_id, title:"Emergency override by <actor>", body: reason, data:{ type:"fleet.alert" } }
```

Companion UI: override button disabled until input `=== "CONFIRM"` (no trim, no case-fold). On submit failure, toast shows server message. On success, banner shows `queued → acknowledged → completed` and inbox receives push.

> **Fence note:** `mobile_push_token` is a `SecretType` (`module-manifests/mobile.json` key `mobile_push_token`, `secret:true`, `default:null`) — it is stored via `POST /push/send` registration, never logged, never returned in `GET /fleet/devices`.

---

## 5. Staleness badge & cache policy (5 m / 24 h)

Constants (from `C:/laragon/www/signsync-ops/api/src/lib/cache.ts`):

```
STALE_MS  = 5 * 60 * 1000        // 5 minutes  — dashboard shows "last seen Xm ago" amber
EXPIRE_MS = 24 * 60 * 60 * 1000  // 24 hours   — delete_after / purge
SWEEP_INTERVAL = 10 * 60 * 1000  // 10 minutes — startCacheSweep()
```

| Age (`now - updated_at` / `now - last_seen`) | Badge | Color | Card behavior | Action gate |
|----------------------------------------------|-------|-------|---------------|-------------|
| `< 5 m` | `fresh` | green dot | normal | all allowed |
| `5 m – 24 h` | `stale` | amber badge + "Xs/m/h ago" | amber border, offline banner if SaaS fetch failed | reboot queued with warning; override blocked if stale |
| `> 24 h` | `purged` / `offline` | grey, removed from default grid (`?stale=true` to show) | greyed or empty state | reboot blocked ("Device data expired") — must refresh |

SaaS and companion share identical thresholds — SaaS `cache.ts` `cacheGet().stale` and `cacheSweep()` purge, companion SQLite mirrors them. NTP note (`COMPANION-SPEC.md` §4.2): fleet schedule coherence requires NTP; companion does not participate in P2P frame sync but must surface staleness correctly when clocks drift.

---

## 6. Protocol reference (AgentRequest / AgentResponse)

**File:** `C:/laragon/www/signsync-ops/protocol/src/lib.rs` (crate `sm_protocol`, archived: `signsync-ops/protocol`)

```rust
// AgentRequest — SaaS/companion → agent :9090  (serde tag = "channel", snake_case)
enum AgentRequest {
  Exec { cmd: String, args: Value, cwd: Option<String> },
  PtyCreate { cols: u16, rows: u16, shell: String },
  PtyInput { id: String, data: String /* base64 */ },
  PtyResize { id: String, cols: u16, rows: u16 },
  PtyClose { id: String },
  LogsSubscribe { service: String, lines: usize /* default 50 */, follow: bool },
  LogsUnsubscribe { id: String },
  Status { service: Option<String> },
  SshExec { host: String, user: String, cmd: String, port: Option<u16>, key_path: Option<String> },
}
// AgentResponse — agent :9090 → SaaS/companion  (serde tag = "type", snake_case)
enum AgentResponse {
  Stream { id: String, stdout: String, stderr: String, done: bool },
  Error { id: String, code: String, message: String },
  PtyData { id: String, data: String /* base64 */ },
  PtyClosed { id: String },
  LogLine { service: String, line: String, timestamp: u64 },
  StatusReport { services: Vec<ServiceStatus> },
  SshResult { id: String, stdout: String, stderr: String, exit_code: i32 },
  Heartbeat,
}
struct ServiceStatus { name: String, status: ServiceState, version: Option<String>, uptime_secs: Option<u64>, memory_mb: Option<u64>, cpu_percent: Option<f32>, ports: Vec<u16>, health_check: Option<String> }
enum ServiceState { Healthy, Degraded, Down, Unknown }
fn new_id() -> String // Uuid::new_v4
```

**TS mirror:** `C:/laragon/www/signsync-ops/api/src/lib/protocol-types.ts` (`ServiceStatus`, `AgentRequest`, `AgentResponse`, `AGENT_ROUTES { health:GET /health, status:POST /status, exec:POST /exec, sse:GET /sse, ws:GET /ws, logs_ws:GET /logs/ws }`). Keep in sync manually — every Rust variant addition must be reflected in TS.

**SaaS fleet mapping:** `C:/laragon/www/signsync-ops/api/src/routes/fleet.ts` — `POST /fleet/command` enqueues `AgentRequest::Exec { cmd: action }` and relays via `wsTunnels` or queues for next `ws:/ws/:instance_id` / `:9090` poll. `C:/laragon/www/signsync-ops/api/src/lib/cache.ts` staleness and `C:/laragon/www/signsync-ops/api/src/lib/db.ts` `fleet_instances`/`fleet_alerts` schema back the `GET /fleet/devices` read.

---

## 7. Companion TS type stub (`src/lib/pairing.ts`)

Companion implements this file (not scaffolded in G2 — G4 provides the contract). Copy-paste starter; it maps 1:1 to protocol + SaaS shapes.

```ts
// signagemaster-companion/src/lib/pairing.ts
// Contract: docs/specs/COMPANION-PAIRING.md  (this file)  +  COMPANION-SPEC.md §4
// Protocol: C:/laragon/www/signsync-ops/protocol/src/lib.rs  (AgentRequest/Response)
// SaaS: C:/laragon/www/signsync-ops/api/src/routes/{auth,fleet}.ts  +  api/src/lib/{cache,protocol-types}.ts
// Manifest: module-manifests/mobile.json  (mobile_push_token SecretType, mobile_heartbeat_interval)

export type PairingRequest = {
  license: string;          // SM-XXXXXXXX  (also accepted as license_key)
  pairingCode: string;      // 6-char pending_pairing_code from desktop :9090 / https://signagemaster.app/pair?c=...
};

export type BindResponse = {
  status: "ok";
  tenant_id: string;
  license_key: string;
  token: string;            // refreshed JWT (Bearer, 7d)
  message: string;
};

export type FleetDevice = {
  instance_id: string;      // canonical id (also aliased as id in mock UI)
  display_name: string;     // human name ("Lobby Display — Main")
  online: boolean;
  last_seen: string;        // ISO8601 — drives staleness badge (5m/24h)
  current_show: string | null;
  current_category: string | null;
  playing: boolean;
  active_displays: number;
  license_tier: string;     // basic | pro | ...
  alerts: Array<{ level: string; source: string; message: string; timestamp: string }>;
  // companion-local derived:
  stale?: boolean;          // ageMs > 5m
  ageMs?: number;
};

export type HealthStatus = {
  instance_id: string;
  status: "healthy" | "degraded" | "down" | "unknown"; // ServiceState
  version: string | null;
  uptime_secs: number | null;
  memory_mb: number | null;
  cpu_percent: number | null;
  ports: number[];
  health_check: string | null;
  at: number;               // ms epoch
};

// --- staleness (C:/laragon/www/signsync-ops/api/src/lib/cache.ts) ---
export const STALE_MS = 5 * 60 * 1000;
export const EXPIRE_MS = 24 * 60 * 60 * 1000;
export function isStale(lastSeenISO: string, now = Date.now()): boolean {
  return now - new Date(lastSeenISO).getTime() > STALE_MS;
}
export function isPurged(lastSeenISO: string, now = Date.now()): boolean {
  return now - new Date(lastSeenISO).getTime() > EXPIRE_MS;
}

// --- pairing helpers ---
export async function bindTenant(baseUrl: string, req: PairingRequest, bearer: string): Promise<BindResponse> {
  const res = await fetch(`${baseUrl}/api/v1/tenants/bind`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ license: req.license, pairingCode: req.pairingCode }),
  });
  if (!res.ok) throw new Error(`bind failed ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchFleetDevices(baseUrl: string, token: string): Promise<FleetDevice[]> {
  const res = await fetch(`${baseUrl}/api/v1/fleet/devices`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`fleet fetch ${res.status}`);
  const data = await res.json() as { instances: FleetDevice[] };
  return data.instances;
}

// FCM token registration (mobile_push_token)
export async function registerPushToken(baseUrl: string, token: string, mobile_push_token: string): Promise<void> {
  await fetch(`${baseUrl}/api/v1/push/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ mobile_push_token, platform: "android" }),
  });
}

// Typed CONFIRM gate — client-side precheck, server is authoritative
export function isConfirm(input: string): boolean { return input === "CONFIRM"; }
```

> **G2 fence:** this file lives in the companion repo (`signagemaster-companion/src/lib/pairing.ts`) — do NOT add it to `masterbuilder/src-tauri` or `crates/modules`. `masterbuilder` only holds this spec doc.

---

## 8. Security notes

- JWT `exp 7d`, `HS256`, `JWT_SECRET` env — never commit `dev-secret-change-in-prod`.
- `mobile_push_token` is `SecretType` — never logged, never echoed in GET; rotate on FCM refresh.
- Pairing codes: 6-char alphanumeric, TTL 10 min, single-use, `409` on reuse.
- `rbac_check` is server-authoritative; companion disables UI eagerly but never trusts client role.
- `CONFIRM` override is `423 locked` when offline — prevents split-brain fleet stop.

---

## 9. Verification (G4)

```bash
# Docs exist
ls -lh docs/specs/COMPANION-PAIRING.md  # masterbuilder
ls -lh C:/laragon/www/signagemaster-companion/docs/API-PAIRING.md  # companion

# Contract strings present (each ≥1)
grep -c "tenants/bind\|mobile_push_token\|CONFIRM\|fleet/devices" docs/specs/COMPANION-PAIRING.md
grep -c "tenants/bind\|mobile_push_token\|CONFIRM\|fleet/devices" C:/laragon/www/signagemaster-companion/docs/API-PAIRING.md

# Desktop stays green (no SDK/IPC touched)
npx tsc --noEmit  # 0
```

**Gate 4 done when:** this file + `signagemaster-companion/docs/API-PAIRING.md` exist with endpoint matrix (§2), offline/RBAC semantics (§3–§5), protocol refs by file path (§6), TS stub for `src/lib/pairing.ts` (§7), `grep -c` counts non-zero, `tsc 0`.

---

## 10. References

- `docs/specs/COMPANION-SPEC.md` §4 (product sync narrative)
- `docs/specs/12-mobile-companion.md` Gate 4
- `module-manifests/mobile.json` (config_fields + feature_flags)
- `C:/laragon/www/signsync-ops/protocol/src/lib.rs` (AgentRequest/Response)
- `C:/laragon/www/signsync-ops/api/src/routes/fleet.ts` (SaaS fleet impl)
- `C:/laragon/www/signsync-ops/api/src/routes/auth.ts` (register/login)
- `C:/laragon/www/signsync-ops/api/src/routes/license.ts` (license tier)
- `C:/laragon/www/signsync-ops/api/src/lib/cache.ts` (STALE_MS/EXPIRE_MS/sweep)
- `C:/laragon/www/signsync-ops/api/src/lib/db.ts` (fleet_instances/alerts)
- `C:/laragon/www/signsync-ops/api/src/lib/protocol-types.ts` (TS mirror)
