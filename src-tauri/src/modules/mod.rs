//! Module registry: trait-based modules, capability bus, event bus, and a
//! persisted, guarded state machine.
//!
//! Phase L delivers the seam from `modularized.md` §3–§4: a module implements
//! the SDK `Module` trait; the host gives it a `ModuleContext` (capability bus)
//! and drives its lifecycle through the `next_state` machine. The same trait is
//! used for embedded (in-process) and sidecar (separate binary) modules — only
//! the `ModuleTransport` differs (see `sidecar` module).

use crate::config::ConfigService;
use crate::db::DbPool;
use crate::error::AppError;
use crate::licensing::EntitlementEngine;
use master_modules::manifest::KeyRing;
use master_modules::module::SidecarTransport;
use master_modules::module::{
    info, next_state, Capability, CapabilitySet, EventBus, Module, ModuleContext, ModuleRequest,
    ModuleResponse, ModuleTransport, Transition,
};
use master_modules::{
    HealthStatus, ModuleClassification, ModuleInfo, ModuleManifest, ModuleMode, ModuleStatus,
};
use rusqlite::OptionalExtension;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

const INIT_SQL: &str = "
CREATE TABLE IF NOT EXISTS module_status (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    error TEXT,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS module_config (
    module_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (module_id, key)
);";

/// Transport that turns a module's capability requests into host service calls.
/// This is the embedded (in-process) implementation; a sidecar would serialise
/// the `ModuleRequest` over stdio/socket instead.
pub struct HostTransport {
    pub db: DbPool,
    pub config: Arc<ConfigService>,
    pub licensing: Arc<EntitlementEngine>,
    pub bus: EventBus,
}

impl ModuleTransport for HostTransport {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        match req {
            ModuleRequest::DbQuery(q) => {
                let conn = self.db.get().map_err(|e| e.to_string())?;
                let res = crate::db::dynamic::query(&conn, &q).map_err(|e| e.to_string())?;
                Ok(ModuleResponse::Rows(res))
            }
            ModuleRequest::DbInsert { table, values } => {
                let conn = self.db.get().map_err(|e| e.to_string())?;
                let id = crate::db::dynamic::insert_row(&conn, &table, &values)
                    .map_err(|e| e.to_string())?;
                Ok(ModuleResponse::RowId(id))
            }
            ModuleRequest::ConfigGet { key } => {
                let cfg = self.config.load().map_err(|e| e.to_string())?;
                let v = cfg
                    .feature_flags
                    .get(&key)
                    .map(|b| serde_json::Value::Bool(*b));
                Ok(ModuleResponse::Value(v))
            }
            ModuleRequest::ConfigSet { key, value } => {
                let mut cfg = self.config.load().map_err(|e| e.to_string())?;
                cfg.feature_flags.insert(key, value_as_bool(&value));
                self.config.save(&cfg).map_err(|e| e.to_string())?;
                Ok(ModuleResponse::Ok)
            }
            ModuleRequest::Entitlement { feature } => {
                Ok(ModuleResponse::Allowed(self.licensing.check(&feature)))
            }
            ModuleRequest::Log { level, message } => {
                tracing::info!(target: "module", "{}: {}", level, message);
                Ok(ModuleResponse::Ok)
            }
            ModuleRequest::Emit { name, payload } => {
                self.bus.publish(&name, payload);
                Ok(ModuleResponse::Ok)
            }
            ModuleRequest::ProvisionSchema(spec) => {
                // Schema writes are privileged; gated by `SchemaProvision` at the
                // CapabilityGate. Here we execute once the gate has allowed it.
                let req = crate::db::dynamic::CreateTableRequest {
                    name: spec.name,
                    columns: spec
                        .columns
                        .into_iter()
                        .map(|c| crate::db::dynamic::ColumnDef {
                            name: c.name,
                            r#type: c.sql_type,
                            nullable: c.nullable,
                            primary_key: c.primary_key,
                            unique: c.unique,
                        })
                        .collect(),
                    drop_if_exists: spec.drop_if_exists,
                };
                let mut conn = self.db.get().map_err(|e| e.to_string())?;
                crate::db::dynamic::create_table(&mut conn, &req).map_err(|e| e.to_string())?;
                Ok(ModuleResponse::Ok)
            }
            // `Can` is intercepted by the CapabilityGate before reaching here; a
            // direct arrival means misconfiguration — answer defensively.
            ModuleRequest::Can(_) => Ok(ModuleResponse::Allowed(false)),
            // Gate 2: an embedded (host) transport is always alive and speaks
            // the current protocol; answer `Ping` directly.
            ModuleRequest::Ping => Ok(ModuleResponse::Pong {
                protocol_version: master_modules::SIDECAR_PROTOCOL_VERSION,
            }),
        }
    }
}

fn value_as_bool(v: &serde_json::Value) -> bool {
    v.as_bool().unwrap_or_else(|| v.as_str() == Some("true"))
}

/// Phase Q — deny-by-default capability gate. Wraps any transport and enforces
/// the module's `CapabilitySet` on every request before delegating. `Log` is
/// always allowed (diagnostics must not be gated); `Can` is answered directly.
/// This is the trust boundary that makes the open module + event surface safe:
/// a module can only read/write/emit/provision what its manifest declared.
pub struct CapabilityGate {
    inner: Arc<dyn ModuleTransport>,
    caps: CapabilitySet,
}

impl CapabilityGate {
    pub fn new(inner: Arc<dyn ModuleTransport>, caps: CapabilitySet) -> Self {
        Self { inner, caps }
    }

    /// Map a request to the capability it requires (None = always allowed).
    fn required_cap(req: &ModuleRequest) -> Option<Capability> {
        match req {
            ModuleRequest::DbQuery(_) => Some(Capability::DbRead),
            ModuleRequest::DbInsert { .. } => Some(Capability::DbWrite),
            ModuleRequest::ProvisionSchema(_) => Some(Capability::SchemaProvision),
            ModuleRequest::ConfigGet { .. } => Some(Capability::ConfigRead),
            ModuleRequest::ConfigSet { .. } => Some(Capability::ConfigWrite),
            ModuleRequest::Emit { .. } => Some(Capability::Emit),
            ModuleRequest::Entitlement { .. } => Some(Capability::Entitlement),
            ModuleRequest::Log { .. } => None,
            ModuleRequest::Can(_) => None,
            // Gate 2: `Ping` is a liveness/handshake probe, not a capability
            // action — always allowed (like `Log`), so a heartbeat never trips
            // the gate regardless of the module's declared capability set.
            ModuleRequest::Ping => None,
        }
    }
}

impl ModuleTransport for CapabilityGate {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        if let ModuleRequest::Can(cap) = &req {
            return Ok(ModuleResponse::Allowed(self.caps.allows(*cap)));
        }
        if let Some(cap) = Self::required_cap(&req) {
            if !self.caps.allows(cap) {
                return Err(format!(
                    "capability denied: {:?} (module missing grant)",
                    cap
                ));
            }
        }
        self.inner.dispatch(req)
    }
}

/// A registered module instance: manifest + the trait object + its context.
struct Entry {
    manifest: Arc<ModuleManifest>,
    module: Arc<dyn Module>,
    ctx: ModuleContext,
    /// Gate 2: for sidecar-mode modules whose binary actually spawned, the live
    /// transport handle. `None` for embedded modules (and for sidecar modules
    /// whose binary was missing and fell back to the host transport). Used by
    /// `health()` to run a liveness (`is_alive`) + heartbeat (`ping`) check.
    sidecar: Option<Arc<SidecarTransport>>,
}

pub struct ModuleRegistry {
    entries: parking_lot::RwLock<HashMap<String, Entry>>,
    status: parking_lot::RwLock<HashMap<String, ModuleStatus>>,
    pool: DbPool,
    bus: EventBus,
    host: Arc<dyn ModuleTransport>,
    ring: KeyRing,
    dir: parking_lot::RwLock<Option<PathBuf>>,
}

impl ModuleRegistry {
    pub fn new(
        pool: DbPool,
        config: Arc<ConfigService>,
        licensing: Arc<EntitlementEngine>,
    ) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(INIT_SQL);
        }
        let bus = EventBus::new();
        // Phase Q: trust anchor. Signature enforcement is opt-in via the
        // `enforce_manifest_signing` config flag (default off = open/dev mode,
        // so existing unsigned manifests still load). When on, we seed the dev
        // keyring and quarantine any manifest that doesn't verify. Production
        // should seed real keys here instead of the dev ring.
        let enforce = config.get_flag("enforce_manifest_signing").unwrap_or(false);
        let ring = if enforce {
            master_modules::manifest::dev_keyring()
        } else {
            KeyRing::new()
        };
        let host: Arc<dyn ModuleTransport> = Arc::new(HostTransport {
            db: pool.clone(),
            config,
            licensing,
            bus: bus.clone(),
        });
        Self {
            entries: parking_lot::RwLock::new(HashMap::new()),
            status: parking_lot::RwLock::new(HashMap::new()),
            pool,
            bus,
            host,
            ring,
            dir: parking_lot::RwLock::new(None),
        }
    }

    /// Scan manifests and register each as an embedded module.
    pub fn scan(&self, dir: &Path) {
        *self.dir.write() = Some(dir.to_path_buf());
        if !dir.exists() {
            return;
        }
        let mut entries = self.entries.write();
        let mut status = self.status.write();
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            let bytes = match std::fs::read(&path) {
                Ok(b) => b,
                Err(_) => continue,
            };
            match ModuleManifest::from_json(&bytes) {
                Ok(manifest) => {
                    let id = manifest.id.clone();
                    let always_active = manifest.always_active;
                    // Phase Q: signature enforcement. If a trust anchor is
                    // configured (ring non-empty) every manifest must carry a
                    // signature that verifies against it; otherwise we quarantine
                    // the module (register as Failed, never start it).
                    if !self.ring.is_empty() {
                        let sig = manifest.signature.as_ref();
                        let ok = sig
                            .map(|s| self.ring.verify(&manifest.canonical_json(), s))
                            .unwrap_or(false);
                        if !ok {
                            tracing::warn!("quarantine {}: manifest unsigned or untrusted", id);
                            status.insert(id.clone(), ModuleStatus::Failed);
                            self.save_status(
                                &id,
                                ModuleStatus::Failed,
                                Some("unsigned/untrusted manifest"),
                            );
                            continue;
                        }
                    }
                    let arc = Arc::new(manifest);
                    // Deny-by-default capability set from the manifest.
                    let caps = CapabilitySet::from_declared(&arc.capabilities);
                    // Gate 2: captured below if a sidecar binary actually spawns.
                    let mut sidecar_handle: Option<Arc<SidecarTransport>> = None;
                    // Pick the transport by mode. Sidecar modules run as a
                    // separate binary (JSON-lines protocol); if the binary is
                    // missing we fall back to the host transport rather than
                    // failing the whole scan. Every transport is wrapped in a
                    // CapabilityGate so the module can only do what it declared.
                    let base: Arc<dyn ModuleTransport> = match arc.mode {
                        ModuleMode::Embedded => self.host.clone(),
                        ModuleMode::Sidecar | ModuleMode::Standalone => {
                            let bin = format!("master-module-{}", id);
                            match SidecarTransport::spawn(&bin, &[]) {
                                Ok(t) => {
                                    // Gate 2: keep a handle so health() can probe
                                    // liveness + heartbeat on the live process.
                                    let arc_t = Arc::new(t);
                                    sidecar_handle = Some(arc_t.clone());
                                    arc_t
                                }
                                Err(e) => {
                                    tracing::warn!(
                                        "sidecar {} unavailable ({}); using host transport",
                                        id,
                                        e
                                    );
                                    self.host.clone()
                                }
                            }
                        }
                    };
                    let transport: Arc<dyn ModuleTransport> =
                        Arc::new(CapabilityGate::new(base, caps.clone()));
                    let ctx = ModuleContext::new(
                        arc.clone(),
                        self.bus.clone(),
                        transport,
                        Arc::new(caps),
                    );
                    let module: Arc<dyn Module> = match id.as_str() {
                        "crm" => Arc::new(CrmModule { id: id.clone() }),
                        // Gate 3: `notes` is the first extracted plugin crate
                        // (crates/plugin-notes), registered behind the
                        // `plugin-notes` feature. With the feature off, notes
                        // falls back to the generic embedded placeholder so
                        // the manifest still registers and the build stays green.
                        #[cfg(feature = "plugin-notes")]
                        "notes" => Arc::new(plugin_notes::NotesModule::new()),
                        _ => Arc::new(EmbeddedModule { id: id.clone() }),
                    };
                    entries.insert(
                        id.clone(),
                        Entry {
                            manifest: arc,
                            module,
                            ctx,
                            sidecar: sidecar_handle,
                        },
                    );
                    let persisted = self.load_status(&id);
                    let st = persisted.unwrap_or_else(|| {
                        if always_active {
                            ModuleStatus::Active
                        } else {
                            ModuleStatus::Registered
                        }
                    });
                    status.insert(id, st);
                }
                Err(e) => tracing::warn!("skip invalid manifest {:?}: {}", path, e),
            }
        }
        tracing::info!("scanned {} module manifests", entries.len());
    }

    /// Re-scan manifests from `dir`, replacing the current registry contents.
    /// Clears prior entries + persisted status so removed manifests stop
    /// lingering in the UI, then runs a fresh `scan`.
    pub fn rescan(&self, dir: &Path) {
        self.entries.write().clear();
        self.status.write().clear();
        self.scan(dir);
    }

    /// Start every module declared `always_active` (or already persisted as
    /// `Active`). The state machine makes repeated calls idempotent, so this is
    /// safe to invoke at boot and again after a rescan. Failed starts are logged
    /// (quarantined/failed modules keep their status) rather than aborting boot.
    ///
    /// Modules are started in **dependency order**: a module's required
    /// dependencies are pulled into the start set and brought up first, so a
    /// suite boots bottom-up (e.g. `db` before anything that builds on it).
    /// Optional dependencies are not force-started. Dependency cycles are broken
    /// safely (the offending modules start in arbitrary order) so boot never
    /// deadlocks on a bad manifest.
    pub fn start_active(&self) {
        // Snapshot the start set + the registered-only required-dependency map.
        let (seed, dep_map): (Vec<String>, HashMap<String, Vec<String>>) = {
            let e = self.entries.read();
            let s = self.status.read();
            let mut seed: Vec<String> = Vec::new();
            for id in e.keys() {
                let always = e
                    .get(id)
                    .map(|en| en.manifest.always_active)
                    .unwrap_or(false);
                let active =
                    *s.get(id).unwrap_or(&ModuleStatus::Registered) == ModuleStatus::Active;
                if always || active {
                    seed.push(id.clone());
                }
            }
            // Only required dependencies that are actually registered can be
            // ordered within this set; the rest are ignored (out-of-set edges).
            let dep_map: HashMap<String, Vec<String>> = e
                .iter()
                .map(|(id, en)| {
                    let ds: Vec<String> = en
                        .manifest
                        .dependencies
                        .iter()
                        .filter(|d| d.required)
                        .map(|d| d.module.clone())
                        .filter(|m| e.contains_key(m))
                        .collect();
                    (id.clone(), ds)
                })
                .collect();
            (seed, dep_map)
        };

        // Expand the start set to include required dependencies so dependents
        // can boot. Optional deps are left to start on demand.
        let mut to_start = seed.clone();
        let mut changed = true;
        while changed {
            changed = false;
            for id in to_start.clone() {
                if let Some(deps) = dep_map.get(&id) {
                    for d in deps {
                        if !to_start.contains(d) {
                            to_start.push(d.clone());
                            changed = true;
                        }
                    }
                }
            }
        }

        // Topologically order so dependencies come up before dependents.
        let ordered = master_modules::module::topo_order(&to_start, &dep_map);
        for id in ordered {
            if let Err(e) = self.start(&id) {
                tracing::warn!("auto-start {} failed: {}", id, e);
            }
        }
    }

    fn load_status(&self, id: &str) -> Option<ModuleStatus> {
        let conn = self.pool.get().ok()?;
        let row: Option<String> = conn
            .query_row(
                "SELECT status FROM module_status WHERE id = ?1",
                [id],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .ok()
            .flatten();
        row.and_then(|s| parse_status(&s))
    }

    fn save_status(&self, id: &str, st: ModuleStatus, err: Option<&str>) {
        if let Ok(conn) = self.pool.get() {
            let _ = conn.execute(
                "INSERT INTO module_status (id, status, error, updated_at) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(id) DO UPDATE SET status = ?2, error = ?3, updated_at = ?4",
                rusqlite::params![id, status_str(st), err, chrono::Utc::now().to_rfc3339()],
            );
        }
    }

    /// Apply a guarded transition; returns Err if the edge is illegal.
    fn transition(&self, id: &str, intent: Transition) -> Result<(), AppError> {
        if !self.entries.read().contains_key(id) {
            return Err(AppError::SubsystemNotFound(id.to_string()));
        }
        let cur = *self
            .status
            .read()
            .get(id)
            .unwrap_or(&ModuleStatus::Registered);
        let to = next_state(cur, intent).ok_or_else(|| {
            AppError::InvalidInput(format!("illegal transition {:?} -> {:?}", cur, intent))
        })?;
        self.status.write().insert(id.to_string(), to);
        self.save_status(id, to, None);
        Ok(())
    }

    pub fn list(&self) -> Vec<ModuleInfo> {
        let e = self.entries.read();
        let s = self.status.read();
        e.values()
            .map(|en| {
                let st = *s.get(&en.manifest.id).unwrap_or(&ModuleStatus::Registered);
                info(en.manifest.as_ref(), st)
            })
            .collect()
    }

    pub fn status(&self, id: &str) -> Option<ModuleStatus> {
        self.status.read().get(id).copied()
    }

    /// Per-module health map (module id -> `HealthStatus`).
    ///
    /// Gate 1 (SDK lifecycle parity): for each registered module we call the
    /// trait's `health_check` when the module is in an active/started state;
    /// modules that aren't started (or manifest-only entries without a real
    /// `Module` impl beyond the placeholder) default to `Healthy`. A module
    /// whose persisted status is `Failed` is reported `Unhealthy`.
    ///
    /// Gate 2 (sidecar heartbeat): for a module that actually spawned a
    /// `SidecarTransport`, we additionally probe the child process: if it is no
    /// longer alive (`is_alive() == false`) or does not answer a `Ping`
    /// (`ping()` errors — includes legacy v0 sidecars and crashed ones), the
    /// module is reported `Unhealthy`. If such a module was `Active` but its
    /// process is dead, we log it and mark its status `Failed` via the state
    /// machine (`Active -> Failed` through `next_state`) so the UI reflects the
    /// crash. This is a lightweight heartbeat, not a supervisor — no automatic
    /// respawn is attempted here.
    pub fn health(&self) -> HashMap<String, HealthStatus> {
        // Collect sidecar modules found dead-while-active so we can apply the
        // Failed transition after releasing the read locks (transition() takes
        // its own write locks).
        let mut mark_failed: Vec<String> = Vec::new();
        let mut out = HashMap::new();
        {
            let e = self.entries.read();
            let s = self.status.read();
            for (id, en) in e.iter() {
                let st = *s.get(id).unwrap_or(&ModuleStatus::Registered);
                let health = match st {
                    ModuleStatus::Failed => HealthStatus::Unhealthy {
                        message: "module failed".into(),
                    },
                    _ if en.sidecar.is_some() => {
                        // Gate 2 heartbeat path for live sidecar modules.
                        let sc = en.sidecar.as_ref().unwrap();
                        if !sc.is_alive() {
                            if st == ModuleStatus::Active {
                                tracing::warn!(
                                    "sidecar {} process is dead while Active; marking Failed",
                                    id
                                );
                                mark_failed.push(id.clone());
                            }
                            HealthStatus::Unhealthy {
                                message: "sidecar process not running".into(),
                            }
                        } else if let Err(err) = sc.ping() {
                            HealthStatus::Unhealthy {
                                message: format!("sidecar heartbeat failed: {err}"),
                            }
                        } else {
                            HealthStatus::Healthy
                        }
                    }
                    ModuleStatus::Active => en.module.health_check(&en.ctx),
                    _ => HealthStatus::Healthy,
                };
                out.insert(id.clone(), health);
            }
        }
        // Simple restart bookkeeping: dead-while-Active sidecars → Failed.
        for id in mark_failed {
            if let Err(e) = self.transition(&id, Transition::Fail) {
                tracing::warn!("could not mark sidecar {} Failed: {}", id, e);
            }
        }
        out
    }

    /// Return the parsed manifest for a module (tables/events/capabilities/
    /// config). Used by the generic module detail page so any of the 59
    /// manifests can be rendered without a hand-written page.
    pub fn manifest(&self, id: &str) -> Option<Arc<ModuleManifest>> {
        self.entries.read().get(id).map(|en| en.manifest.clone())
    }

    /// Persist an updated manifest back to `dir/<id>.json` and re-scan so the
    /// in-memory entry (capabilities, tables, signature) reflects the edit.
    /// Returns the re-loaded manifest on success. Used by the builder's
    /// writable manifest editor (frontier §52-A).
    pub fn update_manifest(&self, id: &str, json: &str) -> Result<ModuleManifest, AppError> {
        // Validate it parses + id matches before touching disk.
        let parsed: ModuleManifest = serde_json::from_str(json)
            .map_err(|e| AppError::InvalidInput(format!("invalid manifest JSON: {e}")))?;
        if parsed.id != id {
            return Err(AppError::InvalidInput(format!(
                "manifest id '{}' does not match path '{}'",
                parsed.id, id
            )));
        }
        let dir = self
            .dir
            .read()
            .clone()
            .ok_or_else(|| AppError::Internal("manifest dir unknown (scan not run)".into()))?;
        let path = dir.join(format!("{id}.json"));
        std::fs::write(&path, json)
            .map_err(|e| AppError::Internal(format!("write {}: {e}", path.display())))?;
        self.scan(&dir);
        self.manifest(id)
            .map(|a| (*a).clone())
            .ok_or_else(|| AppError::Internal(format!("manifest '{id}' missing after rescan")))
    }

    /// Start a module: drive the state machine and invoke the trait `start`.
    pub fn start(&self, id: &str) -> Result<(), AppError> {
        self.transition(id, Transition::Start)?;
        let ctrl: Option<(Arc<dyn Module>, ModuleContext)> = self
            .entries
            .read()
            .get(id)
            .map(|en| (en.module.clone(), en.ctx.clone()));
        if let Some((module, ctx)) = ctrl {
            // Gate 1 (SDK lifecycle parity): run `init` before `start`. Both are
            // default-no-op on the trait, so existing modules are unaffected.
            if let Err(e) = module.init(&ctx) {
                self.transition(id, Transition::Fail).ok();
                self.save_status(id, ModuleStatus::Failed, Some(&e));
                return Err(AppError::Internal(format!(
                    "module {} init failed: {}",
                    id, e
                )));
            }
            if let Err(e) = module.start(&ctx) {
                self.transition(id, Transition::Fail).ok();
                self.save_status(id, ModuleStatus::Failed, Some(&e));
                return Err(AppError::Internal(format!(
                    "module {} start failed: {}",
                    id, e
                )));
            }
        }
        self.transition(id, Transition::Succeed)
    }

    pub fn stop(&self, id: &str) -> Result<(), AppError> {
        self.transition(id, Transition::Stop)?;
        let ctrl: Option<(Arc<dyn Module>, ModuleContext)> = self
            .entries
            .read()
            .get(id)
            .map(|en| (en.module.clone(), en.ctx.clone()));
        if let Some((module, ctx)) = ctrl {
            let _ = module.stop(&ctx);
        }
        self.transition(id, Transition::Succeed)
    }

    pub fn restart(&self, id: &str) -> Result<(), AppError> {
        self.stop(id)?;
        self.start(id)
    }

    pub fn ensure_active(&self, id: &str) -> Result<(), AppError> {
        match self.status(id) {
            Some(ModuleStatus::Active) => Ok(()),
            Some(_) => self.start(id),
            None => Err(AppError::SubsystemNotFound(id.to_string())),
        }
    }

    /// Subscribe the caller to a module event (read side of the event bus).
    pub fn subscribe(&self, name: &str) -> master_modules::module::EventReceiver {
        self.bus.subscribe(name)
    }

    /// Shared event bus (used to attach the automation/webhook engine).
    pub fn bus(&self) -> EventBus {
        self.bus.clone()
    }

    /// Host capability transport (used by the automation engine to dispatch
    /// module requests as rule actions).
    pub fn host_transport(&self) -> Arc<dyn ModuleTransport> {
        self.host.clone()
    }

    pub fn classifications(&self) -> Vec<ModuleClassification> {
        let e = self.entries.read();
        e.values().map(|en| en.manifest.classification).collect()
    }

    /// Persist a single per-module config key/value pair.
    pub fn set_module_config(
        &self,
        module_id: &str,
        key: &str,
        value: &str,
    ) -> Result<(), AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        conn.execute(
            "INSERT INTO module_config (module_id, key, value) VALUES (?1, ?2, ?3)
             ON CONFLICT(module_id, key) DO UPDATE SET value = ?3",
            rusqlite::params![module_id, key, value],
        )
        .map_err(|e| AppError::Database(e.to_string()))?;
        Ok(())
    }

    /// Load all per-module config key/value pairs for `module_id`.
    pub fn get_module_config(&self, module_id: &str) -> Result<HashMap<String, String>, AppError> {
        let conn = self
            .pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT key, value FROM module_config WHERE module_id = ?1")
            .map_err(|e| AppError::Database(e.to_string()))?;
        let rows = stmt
            .query_map(rusqlite::params![module_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })
            .map_err(|e| AppError::Database(e.to_string()))?;
        let mut out = HashMap::new();
        for row in rows {
            let (k, v) = row.map_err(|e| AppError::Database(e.to_string()))?;
            out.insert(k, v);
        }
        Ok(out)
    }
}

/// Placeholder embedded module. A real module (crm, signage, vault...) would
/// implement `Module` and register itself; this proves the trait + context +
/// capability-bus path end to end.
struct EmbeddedModule {
    id: String,
}

impl Module for EmbeddedModule {
    fn id(&self) -> &str {
        &self.id
    }
    fn start(&self, ctx: &ModuleContext) -> Result<(), String> {
        ctx.request(ModuleRequest::Log {
            level: "info".into(),
            message: format!("module {} started", self.id),
        })?;
        Ok(())
    }
    fn stop(&self, _ctx: &ModuleContext) -> Result<(), String> {
        Ok(())
    }
}

/// CV2 pilot — a real business module (CRM) that provisions its own schema via
/// the capability bus. This proves the Phase Q infrastructure end-to-end: the
/// `crm` manifest declares `schema_provision` + `db_read` + `db_write` + `emit`,
/// the `CapabilityGate` allows those, and on start the module builds its tables
/// through `ModuleRequest::ProvisionSchema` (no host-specific code). The same
/// module code would run embedded or as a sidecar unchanged.
struct CrmModule {
    id: String,
}

impl Module for CrmModule {
    fn id(&self) -> &str {
        &self.id
    }
    fn start(&self, ctx: &ModuleContext) -> Result<(), String> {
        // Provision the contacts table (id PK + indexed email + name).
        ctx.request(ModuleRequest::ProvisionSchema(
            master_modules::model::TableSpec {
                name: "crm_contacts".into(),
                columns: vec![
                    master_modules::model::ColumnSpec {
                        name: "email".into(),
                        sql_type: "TEXT".into(),
                        nullable: false,
                        primary_key: false,
                        unique: true,
                    },
                    master_modules::model::ColumnSpec {
                        name: "full_name".into(),
                        sql_type: "TEXT".into(),
                        nullable: false,
                        primary_key: false,
                        unique: false,
                    },
                    master_modules::model::ColumnSpec {
                        name: "company".into(),
                        sql_type: "TEXT".into(),
                        nullable: true,
                        primary_key: false,
                        unique: false,
                    },
                ],
                drop_if_exists: false,
            },
        ))?;
        // Provision the deals table.
        ctx.request(ModuleRequest::ProvisionSchema(
            master_modules::model::TableSpec {
                name: "crm_deals".into(),
                columns: vec![
                    master_modules::model::ColumnSpec {
                        name: "title".into(),
                        sql_type: "TEXT".into(),
                        nullable: false,
                        primary_key: false,
                        unique: false,
                    },
                    master_modules::model::ColumnSpec {
                        name: "amount".into(),
                        sql_type: "REAL".into(),
                        nullable: false,
                        primary_key: false,
                        unique: false,
                    },
                    master_modules::model::ColumnSpec {
                        name: "stage".into(),
                        sql_type: "TEXT".into(),
                        nullable: false,
                        primary_key: false,
                        unique: false,
                    },
                ],
                drop_if_exists: false,
            },
        ))?;
        ctx.request(ModuleRequest::Log {
            level: "info".into(),
            message: "crm schema provisioned".into(),
        })?;
        // Announce readiness so automations can react (e.g. seed demo data).
        ctx.emit("crm.ready", serde_json::json!({ "module": "crm" }));
        Ok(())
    }
    fn stop(&self, _ctx: &ModuleContext) -> Result<(), String> {
        Ok(())
    }
}

// Gate 3: the `notes` module now lives in its own crate — `crates/plugin-notes`
// (see docs/specs/11-plugin-architecture-evolution.md §Gate 3). It is registered
// above behind `#[cfg(feature = "plugin-notes")]`; with the feature disabled the
// notes manifest falls back to the generic `EmbeddedModule` placeholder.

fn status_str(s: ModuleStatus) -> &'static str {
    match s {
        ModuleStatus::Registered => "registered",
        ModuleStatus::Starting => "starting",
        ModuleStatus::Active => "active",
        ModuleStatus::Stopping => "stopping",
        ModuleStatus::Stopped => "stopped",
        ModuleStatus::Failed => "failed",
    }
}

fn parse_status(s: &str) -> Option<ModuleStatus> {
    match s {
        "registered" => Some(ModuleStatus::Registered),
        "starting" => Some(ModuleStatus::Starting),
        "active" => Some(ModuleStatus::Active),
        "stopping" => Some(ModuleStatus::Stopping),
        "stopped" => Some(ModuleStatus::Stopped),
        "failed" => Some(ModuleStatus::Failed),
        _ => None,
    }
}
