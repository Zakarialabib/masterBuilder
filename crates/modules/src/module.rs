//! The runtime `Module` trait + capability bus + event bus.
//!
//! This is the seam that makes a module portable across Master, Simple-Signage,
//! and smeMaster. A module implements `Module`; the host gives it a
//! `ModuleContext` (a capability bus: database, config, events, log) and drives
//! its state machine. How it actually runs (embedded in-process, or as a sidecar
//! binary) is decided by `ModuleMode` in the manifest — see `sidecar.rs`.

use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};

use crate::{HealthStatus, ModuleInfo, ModuleManifest, ModuleStatus};

/// Gate 2 — sidecar wire protocol version. Bumped when the JSON-lines
/// `ModuleRequest`/`ModuleResponse` contract changes in a way sidecars must
/// negotiate. A sidecar that answers `Ping` with `Pong { protocol_version }`
/// declares which version it speaks; a legacy sidecar that ignores `Ping`
/// (never replies `Pong`) is treated as protocol **v0**.
pub const SIDECAR_PROTOCOL_VERSION: u32 = 1;

/// A capability a module may be granted. The host enforces these denylist-style:
/// a module may only perform an action if its `CapabilitySet` contains the
/// matching capability (or grants all). This is the Phase Q trust boundary that
/// makes the open module + event surface safe.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Capability {
    #[serde(alias = "schema_provision", alias = "schema-provision")]
    SchemaProvision,
    #[serde(alias = "db_read", alias = "db-read")]
    DbRead,
    #[serde(alias = "db_write", alias = "db-write")]
    DbWrite,
    #[serde(alias = "config_read", alias = "config-read")]
    ConfigRead,
    #[serde(alias = "config_write", alias = "config-write")]
    ConfigWrite,
    #[serde(alias = "emit")]
    Emit,
    #[serde(alias = "entitlement")]
    Entitlement,
    #[serde(alias = "network_fetch", alias = "network-fetch")]
    NetworkFetch,
    #[serde(alias = "filesystem_read", alias = "filesystem-read")]
    FilesystemRead,
    #[serde(alias = "filesystem_write", alias = "filesystem-write")]
    FilesystemWrite,
    #[serde(alias = "module_request", alias = "module-request")]
    ModuleRequest,
    /// Wildcard: grant everything (infrastructure/core only).
    #[serde(rename = "*", alias = "all")]
    All,
}

/// The set of capabilities granted to a module. Deny-by-default: `allows`
/// returns false unless the capability (or `All`) is present.
#[derive(Debug, Clone, Default)]
pub struct CapabilitySet {
    caps: std::collections::HashSet<Capability>,
    grant_all: bool,
}

impl CapabilitySet {
    pub fn new() -> Self {
        Self::default()
    }

    /// Build from a manifest's declared `capabilities` list. The string `"*"`
    /// (or `Capability::All`) enables grant-all.
    pub fn from_declared(declared: &[Capability]) -> Self {
        let mut set = Self::default();
        for c in declared {
            if *c == Capability::All {
                set.grant_all = true;
            } else {
                set.caps.insert(*c);
            }
        }
        set
    }

    pub fn allows(&self, cap: Capability) -> bool {
        self.grant_all || self.caps.contains(&cap)
    }

    pub fn is_empty(&self) -> bool {
        !self.grant_all && self.caps.is_empty()
    }
}

/// A typed request a module makes of the host's capability bus.
///
/// Rather than handing modules raw handles (which would couple them to
/// Tauri/rusqlite), they call `ctx.request(ModuleRequest::...)`. The host
/// interprets the request with full access to its services. This keeps the
/// SDK free of app-specific imports and is what lets the *same* module code
/// run embedded or inside a sidecar.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ModuleRequest {
    /// Run a structured read against the shared DB (see `assets`/CrudBuilder).
    DbQuery(crate::query::QueryRequest),
    /// Insert a row; returns the new row id.
    DbInsert {
        table: String,
        values: HashMap<String, serde_json::Value>,
    },
    /// Provision/alter a table (CREATE/ALTER/DROP). Gated by `SchemaProvision`.
    ProvisionSchema(crate::model::TableSpec),
    /// Read a config value (key).
    ConfigGet { key: String },
    /// Persist a config value.
    ConfigSet {
        key: String,
        value: serde_json::Value,
    },
    /// Query an entitlement (feature → bool).
    Entitlement { feature: String },
    /// Emit a structured log line.
    Log { level: String, message: String },
    /// Publish an event on the bus.
    Emit {
        name: String,
        payload: serde_json::Value,
    },
    /// Pre-check a capability (deny-by-default; host returns `Allowed`).
    Can(Capability),
    /// Gate 2 (sidecar protocol v1): liveness/handshake probe. The host sends
    /// this to a sidecar to check it is alive and learn its protocol version.
    /// A sidecar that answers `Pong` speaks v1+; one that doesn't understand
    /// `Ping` (legacy v0) may ignore it — the host treats absence of a `Pong`
    /// reply as protocol v0. Additive: unrelated to the capability bus, so it
    /// requires no capability grant.
    Ping,
}

/// The host's reply to a `ModuleRequest`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ModuleResponse {
    Rows(crate::query::QueryResult),
    RowId(u64),
    Value(Option<serde_json::Value>),
    Ok,
    Allowed(bool),
    Unit,
    /// Gate 2 (sidecar protocol v1): reply to `Ping`. Carries the sidecar's
    /// supported protocol version. Sidecars built against this SDK answer with
    /// `SIDECAR_PROTOCOL_VERSION`.
    Pong {
        protocol_version: u32,
    },
}

/// Capability bus handed to every module. Cheap to clone (Arc inside).
#[derive(Clone)]
pub struct ModuleContext {
    pub manifest: Arc<ModuleManifest>,
    bus: EventBus,
    sender: Arc<dyn ModuleTransport + Send + Sync>,
    caps: Arc<CapabilitySet>,
}

impl ModuleContext {
    pub fn new(
        manifest: Arc<ModuleManifest>,
        bus: EventBus,
        sender: Arc<dyn ModuleTransport + Send + Sync>,
        caps: Arc<CapabilitySet>,
    ) -> Self {
        Self {
            manifest,
            bus,
            sender,
            caps,
        }
    }

    /// Make a capability request to the host.
    pub fn request(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        self.sender.dispatch(req)
    }

    /// Pre-check a capability (deny-by-default). Mirrors the host's gate so a
    /// module can avoid a denied request, but enforcement still happens host-side.
    pub fn can(&self, cap: Capability) -> bool {
        self.caps.allows(cap)
    }

    /// Subscribe to an event; returns a receiver end.
    pub fn subscribe(&self, name: &str) -> EventReceiver {
        self.bus.subscribe(name)
    }

    /// Publish an event (also reachable via `ModuleRequest::Emit`).
    pub fn emit(&self, name: &str, payload: serde_json::Value) {
        self.bus.publish(name, payload);
    }
}

/// The transport a module uses to reach the host. `EmbeddedModule` implements
/// this directly against host services; `SidecarModule` serialises requests
/// over stdio/socket.
pub trait ModuleTransport: Send + Sync {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String>;
}

/// The trait every module implements. `init` returns a boxed controller; the
/// host calls `start`/`stop` to drive the state machine.
pub trait Module: Send + Sync {
    /// Human-readable id (must match the manifest `id`).
    fn id(&self) -> &str;

    /// One-time initialization, run **before** `start`. Use it to validate
    /// config/dependencies and prepare resources. Default is a no-op so
    /// existing modules stay source-compatible (non-breaking). Sync by design
    /// — this crate has no async trait dependency.
    fn init(&self, _ctx: &ModuleContext) -> Result<(), String> {
        Ok(())
    }

    /// One-time setup; receives the capability bus. Must not block long.
    fn start(&self, ctx: &ModuleContext) -> Result<(), String>;

    /// Tear down; release resources, stop background work.
    fn stop(&self, ctx: &ModuleContext) -> Result<(), String>;

    /// Report runtime health. Default assumes `Healthy`; modules with real
    /// dependencies (DB, sockets, sidecars) override this. Non-breaking default.
    fn health_check(&self, _ctx: &ModuleContext) -> HealthStatus {
        HealthStatus::Healthy
    }

    /// Whether a failure of this module should be treated as critical by the
    /// host (e.g. block boot / surface an alert). Default `false`.
    fn is_critical(&self) -> bool {
        false
    }
}

/// Cross-cutting event handler. The host attaches these to the `EventBus` so
/// that *every* published event (from any module) is also fanned out to
/// webhooks, automation rules, and the audit log — without changing a single
/// `emit` call site. Kept as a trait (not a closure) so handlers can carry
/// host services (DB, network) and be registered/named.
pub trait EventHandler: Send + Sync {
    fn handle(&self, name: &str, payload: &serde_json::Value);
}

/// Minimal pub/sub event bus shared by all modules (in-process instance).
#[derive(Clone)]
pub struct EventBus {
    inner: Arc<Mutex<HashMap<String, Vec<EventReceiver>>>>,
    handlers: Arc<Mutex<Vec<Arc<dyn EventHandler>>>>,
}

/// A cloneable multi-producer, multi-consumer-ish receiver. We keep it simple:
/// a channel per subscriber.
#[derive(Clone)]
pub struct EventReceiver {
    tx: Arc<Mutex<Vec<(String, serde_json::Value)>>>,
}

impl EventReceiver {
    pub fn try_recv(&self) -> Option<(String, serde_json::Value)> {
        let mut q = self.tx.lock().unwrap();
        if q.is_empty() {
            None
        } else {
            Some(q.remove(0))
        }
    }

    pub fn drain(&self) -> Vec<(String, serde_json::Value)> {
        let mut q = self.tx.lock().unwrap();
        std::mem::take(&mut *q)
    }
}

impl EventBus {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(HashMap::new())),
            handlers: Arc::new(Mutex::new(Vec::new())),
        }
    }

    pub fn subscribe(&self, name: &str) -> EventReceiver {
        let rx = EventReceiver {
            tx: Arc::new(Mutex::new(Vec::new())),
        };
        self.inner
            .lock()
            .unwrap()
            .entry(name.to_string())
            .or_default()
            .push(rx.clone());
        rx
    }

    /// Register a cross-cutting handler invoked on every `publish`
    /// (webhooks, automation, audit). Handlers run after subscribers receive
    /// the event, in registration order. A panic in one handler is contained
    /// so it can't break the publisher.
    pub fn add_handler(&self, handler: Arc<dyn EventHandler>) {
        self.handlers.lock().unwrap().push(handler);
    }

    pub fn publish(&self, name: &str, payload: serde_json::Value) {
        // Deliver to in-process subscribers first.
        let subs = self.inner.lock().unwrap();
        if let Some(list) = subs.get(name) {
            for rx in list {
                rx.tx
                    .lock()
                    .unwrap()
                    .push((name.to_string(), payload.clone()));
            }
        }
        // Snapshot the cross-cutting handlers while still under the subscriber
        // lock, then release it so a handler re-entering the bus can't deadlock.
        let handlers: Vec<Arc<dyn EventHandler>> = self.handlers.lock().unwrap().clone();
        drop(subs);
        for h in handlers {
            let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                h.handle(name, &payload);
            }))
            .map_err(|e| eprintln!("event handler panicked on {}: {:?}", name, e));
        }
    }
}

impl Default for EventBus {
    fn default() -> Self {
        Self::new()
    }
}

/// State-machine transition guard: only these edges are legal. Mirrors
/// `modularized.md` §4.1. Any other transition is a bug and returns `None`,
/// so the host surfaces it instead of entering an inconsistent state.
pub fn next_state(current: ModuleStatus, intent: Transition) -> Option<ModuleStatus> {
    use ModuleStatus::*;
    use Transition::*;
    match (current, intent) {
        (Registered, Start) => Some(Starting),
        (Starting, Succeed) => Some(Active),
        (Starting, Fail) => Some(Failed),
        (Active, Stop) => Some(Stopping),
        // Gate 2: a sidecar module can crash while Active (its child process
        // dies). The heartbeat marks it Failed directly, so allow this edge.
        (Active, Fail) => Some(Failed),
        // Idempotent restart: an always_active module is marked Active at scan
        // time, so `start_active` must be able to (re)run its `start()` without
        // the state machine rejecting Active -> Starting. This is what makes
        // always_active modules actually boot (provision schemas, etc.).
        (Active, Start) => Some(Starting),
        (Stopping, Succeed) => Some(Stopped),
        (Stopping, Fail) => Some(Failed),
        (Stopped, Start) => Some(Starting),
        (Failed, Start) => Some(Starting),
        (Registered, Stop) => Some(Stopped), // already stopped
        _ => None,
    }
}

#[derive(Debug, Clone, Copy)]
pub enum Transition {
    Start,
    Stop,
    Succeed,
    Fail,
}

/// Compute a `ModuleInfo` snapshot from a manifest + status (UI shape).
pub fn info(manifest: &ModuleManifest, status: ModuleStatus) -> ModuleInfo {
    ModuleInfo {
        id: manifest.id.clone(),
        name: manifest.name.clone(),
        version: manifest.version.clone(),
        classification: manifest.classification,
        status,
        capabilities: manifest.capabilities.clone(),
        signed: manifest.signature.is_some(),
        config_fields: manifest.config_fields.clone(),
        architecture: Some(manifest.architecture()),
        protocol_version: manifest.protocol_version,
        feature_flags: manifest.feature_flags.clone(),
        tool_types: manifest.tool_types.clone(),
        suites: manifest.suites.clone(),
    }
}

/// Kahn topological sort over a set of node ids, ordered by `deps[id]`
/// (the ids `id` depends on, each also present in the set).
///
/// Dependencies are emitted **before** their dependents so a suite boots in
/// dependency order (e.g. `db` before anything that builds on it). Edges to
/// ids outside the set, and self-edges, are ignored — they can't be ordered
/// within this set and the caller starts them independently.
///
/// On a dependency cycle the algorithm can't fully order the graph; the
/// remaining nodes are appended in input order so the caller always makes
/// forward progress (boot must never deadlock on a bad manifest). Callers
/// should still log when `order.len() < ids.len()` never happens here — the
/// append-unordered path guarantees the full set is returned.
pub fn topo_order(ids: &[String], deps: &HashMap<String, Vec<String>>) -> Vec<String> {
    let set: HashSet<&String> = ids.iter().collect();
    let mut indegree: HashMap<String, usize> = HashMap::new();
    let mut adj: HashMap<String, Vec<String>> = HashMap::new();
    for id in ids {
        indegree.entry(id.clone()).or_insert(0);
        adj.entry(id.clone()).or_default();
    }
    for id in ids {
        for d in deps.get(id).into_iter().flatten() {
            if d != id && set.contains(d) {
                *indegree.entry(id.clone()).or_insert(0) += 1;
                adj.entry(d.clone()).or_default().push(id.clone());
            }
        }
    }
    // Stable queue: seed with indegree-0 nodes in input order so boot order is
    // deterministic when several suites have no inter-dependencies.
    let mut queue: VecDeque<String> = ids
        .iter()
        .filter(|i| indegree.get(*i).copied().unwrap_or(0) == 0)
        .cloned()
        .collect();
    let mut order: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    while let Some(n) = queue.pop_front() {
        if !seen.insert(n.clone()) {
            continue;
        }
        order.push(n.clone());
        if let Some(neighbors) = adj.get(&n) {
            for m in neighbors {
                if let Some(d) = indegree.get_mut(m) {
                    *d -= 1;
                    if *d == 0 {
                        queue.push_back(m.clone());
                    }
                }
            }
        }
    }
    // Cycle remainder: append nodes not yet emitted (stable input order).
    for id in ids {
        if !seen.contains(id) {
            order.push(id.clone());
        }
    }
    order
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{ConfigField, ModuleClassification, ModuleMode};
    use std::collections::HashMap;

    fn manifest_with_config(id: &str, config: Vec<&str>) -> ModuleManifest {
        ModuleManifest {
            id: id.into(),
            name: id.into(),
            description: String::new(),
            manifest_version: 1,
            version: "0.1.0".into(),
            classification: ModuleClassification::Infrastructure,
            dependencies: vec![],
            tables: vec![],
            events: vec![],
            config_fields: config
                .into_iter()
                .map(|k| ConfigField {
                    key: k.into(),
                    label: k.into(),
                    field_type: "string".into(),
                    required: false,
                    secret: false,
                    hint: None,
                    default: None,
                })
                .collect(),
            always_active: false,
            mode: ModuleMode::Embedded,
            capabilities: vec![],
            signature: None,
            architecture: None,
            events_io: None,
            feature_flags: vec![],
            tool_types: vec![],
            suites: vec![],
            protocol_version: None,
        }
    }

    #[test]
    fn info_carries_config_fields_from_manifest() {
        let m = manifest_with_config("db", vec!["wal_mode", "pool_max_size"]);
        let info = info(&m, ModuleStatus::Active);
        assert_eq!(info.id, "db");
        assert_eq!(info.config_fields.len(), 2);
        assert_eq!(info.config_fields[0].key, "wal_mode");
        assert_eq!(info.config_fields[1].key, "pool_max_size");
    }

    #[test]
    fn topo_order_puts_dependencies_first() {
        // db <- auth <- modules : auth depends on db, modules depends on auth.
        let mut deps: HashMap<String, Vec<String>> = HashMap::new();
        deps.insert("db".into(), vec![]);
        deps.insert("auth".into(), vec!["db".into()]);
        deps.insert("modules".into(), vec!["auth".into()]);
        let ids = vec!["modules".into(), "auth".into(), "db".into()];
        let order = topo_order(&ids, &deps);
        assert_eq!(order, vec!["db", "auth", "modules"]);
    }

    #[test]
    fn topo_order_ignores_out_of_set_and_self_edges() {
        let mut deps: HashMap<String, Vec<String>> = HashMap::new();
        deps.insert("a".into(), vec!["missing".into(), "a".into()]);
        deps.insert("b".into(), vec!["a".into()]);
        let ids = vec!["b".into(), "a".into()];
        let order = topo_order(&ids, &deps);
        // `missing` is out of set and the self-edge is dropped, so a precedes b.
        assert_eq!(order, vec!["a", "b"]);
    }

    #[test]
    fn topo_order_breaks_cycles_without_panic() {
        // a <-> b cycle: both get emitted (cycle remainder), no deadlock.
        let mut deps: HashMap<String, Vec<String>> = HashMap::new();
        deps.insert("a".into(), vec!["b".into()]);
        deps.insert("b".into(), vec!["a".into()]);
        deps.insert("c".into(), vec![]);
        let ids = vec!["a".into(), "b".into(), "c".into()];
        let order = topo_order(&ids, &deps);
        assert_eq!(order.len(), 3);
        assert!(order.contains(&"a".to_string()));
        assert!(order.contains(&"b".to_string()));
        assert!(order.contains(&"c".to_string()));
    }

    /// A minimal `Module` that only implements the required methods, exercising
    /// the non-breaking default impls of `init` / `health_check` / `is_critical`.
    struct DummyModule;
    impl Module for DummyModule {
        fn id(&self) -> &str {
            "dummy"
        }
        fn start(&self, _ctx: &ModuleContext) -> Result<(), String> {
            Ok(())
        }
        fn stop(&self, _ctx: &ModuleContext) -> Result<(), String> {
            Ok(())
        }
    }

    fn dummy_ctx() -> ModuleContext {
        struct NoopTransport;
        impl ModuleTransport for NoopTransport {
            fn dispatch(&self, _req: ModuleRequest) -> Result<ModuleResponse, String> {
                Ok(ModuleResponse::Unit)
            }
        }
        let manifest = Arc::new(manifest_with_config("dummy", vec![]));
        ModuleContext::new(
            manifest,
            EventBus::new(),
            Arc::new(NoopTransport),
            Arc::new(CapabilitySet::new()),
        )
    }

    #[test]
    fn module_trait_defaults_are_healthy_and_init_ok() {
        let m = DummyModule;
        let ctx = dummy_ctx();
        assert_eq!(m.init(&ctx), Ok(()));
        assert_eq!(m.health_check(&ctx), HealthStatus::Healthy);
        assert!(!m.is_critical());
    }

    #[test]
    fn ping_pong_round_trips_over_json_lines() {
        // Gate 2: the sidecar wire protocol serializes ModuleRequest/Response as
        // one JSON object per line. Ping/Pong must round-trip unchanged.
        let req = ModuleRequest::Ping;
        let line = serde_json::to_string(&req).unwrap();
        assert_eq!(line, r#""Ping""#);
        let back: ModuleRequest = serde_json::from_str(&line).unwrap();
        assert!(matches!(back, ModuleRequest::Ping));

        let resp = ModuleResponse::Pong {
            protocol_version: SIDECAR_PROTOCOL_VERSION,
        };
        let line = serde_json::to_string(&resp).unwrap();
        assert_eq!(line, r#"{"Pong":{"protocol_version":1}}"#);
        let back: ModuleResponse = serde_json::from_str(&line).unwrap();
        match back {
            ModuleResponse::Pong { protocol_version } => {
                assert_eq!(protocol_version, SIDECAR_PROTOCOL_VERSION);
            }
            other => panic!("expected Pong, got {other:?}"),
        }
    }

    #[test]
    fn existing_variants_still_deserialize_additively() {
        // Additive-only guarantee: variants that predate Gate 2 must keep
        // parsing exactly as before (no tag/shape drift).
        let ok: ModuleResponse = serde_json::from_str(r#""Ok""#).unwrap();
        assert!(matches!(ok, ModuleResponse::Ok));
        let log: ModuleRequest =
            serde_json::from_str(r#"{"Log":{"level":"info","message":"hi"}}"#).unwrap();
        assert!(matches!(log, ModuleRequest::Log { .. }));
    }

    #[test]
    fn active_can_fail_on_sidecar_crash() {
        // Gate 2: a crashed sidecar transitions Active -> Failed.
        assert_eq!(
            next_state(ModuleStatus::Active, Transition::Fail),
            Some(ModuleStatus::Failed)
        );
    }
}

/// Transport that runs a module as a separate binary (`ModuleMode::Sidecar`).
///
/// The host writes one JSON `ModuleRequest` per line to the child's stdin; the
/// child writes one JSON `ModuleResponse` per line to stdout. This keeps the
/// exact same capability-bus contract as `EmbeddedModule` — only the transport
/// differs — so a module is portable between in-process and sidecar execution
/// with zero trait changes.
///
/// The child reads until EOF on stdin, then exits. A real host pairs this with
/// `tauri_plugin_shell` (for bundled sidecars) or `std::process::Command`.
pub struct SidecarTransport {
    child: Mutex<std::process::Child>,
}

impl SidecarTransport {
    /// Spawn `program` (e.g. the module's sidecar binary). The binary must
    /// speak the JSON-lines `ModuleRequest`/`ModuleResponse` protocol.
    pub fn spawn(program: &str, args: &[&str]) -> std::io::Result<Self> {
        let child = std::process::Command::new(program)
            .args(args)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .spawn()?;
        Ok(Self {
            child: Mutex::new(child),
        })
    }

    /// Gate 2 — send a `Ping` and expect a `Pong { protocol_version }`.
    ///
    /// Returns the sidecar's declared protocol version on success. A legacy
    /// (v0) sidecar that does not understand `Ping` will either not reply, reply
    /// with something other than `Pong`, or fail to parse; **all of those cases
    /// are treated as an error** (`Err`) so the caller can decide whether to
    /// fall back to v0 or mark the module unhealthy. A live v1 sidecar returns
    /// `Ok(SIDECAR_PROTOCOL_VERSION)` (or whatever version it declares).
    pub fn ping(&self) -> Result<u32, String> {
        match self.dispatch(ModuleRequest::Ping)? {
            ModuleResponse::Pong { protocol_version } => Ok(protocol_version),
            other => Err(format!("unexpected reply to Ping: {other:?}")),
        }
    }

    /// Gate 2 — non-blocking liveness check. Returns `true` if the child
    /// process has **not** exited (still running), `false` if it has exited or
    /// its status can't be read. Uses `try_wait`, so it never blocks.
    pub fn is_alive(&self) -> bool {
        let mut child = match self.child.lock() {
            Ok(c) => c,
            Err(_) => return false,
        };
        matches!(child.try_wait(), Ok(None))
    }
}

impl ModuleTransport for SidecarTransport {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        let mut child = self.child.lock().unwrap();
        let line = serde_json::to_string(&req).map_err(|e| e.to_string())?;

        // Write the request (borrow stdin, then release before touching stdout).
        {
            let stdin = child
                .stdin
                .as_mut()
                .ok_or_else(|| "sidecar stdin unavailable".to_string())?;
            use std::io::Write;
            stdin
                .write_all(line.as_bytes())
                .and_then(|_| stdin.write_all(b"\n"))
                .and_then(|_| stdin.flush())
                .map_err(|e| e.to_string())?;
        }

        // Read the response (separate mutable borrow of stdout).
        let stdout = child
            .stdout
            .as_mut()
            .ok_or_else(|| "sidecar stdout unavailable".to_string())?;
        use std::io::BufRead;
        let mut reader = std::io::BufReader::new(stdout);
        let mut buf = String::new();
        reader.read_line(&mut buf).map_err(|e| e.to_string())?;
        serde_json::from_str(buf.trim()).map_err(|e| e.to_string())
    }
}

impl Drop for SidecarTransport {
    fn drop(&mut self) {
        let _ = self.child.lock().unwrap().kill();
    }
}
