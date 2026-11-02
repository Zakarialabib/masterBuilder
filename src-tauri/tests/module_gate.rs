//! Host-side integration test: the `CapabilityGate` enforces deny-by-default.
//!
//! We don't need a DB here — we wrap a dummy `ModuleTransport` with a
//! `CapabilityGate` and assert that (a) a capability the manifest did NOT
//! declare is rejected, (b) a declared capability is forwarded, and (c) the
//! `Can` pre-check answers truthfully.

use master::modules::CapabilityGate;
use master_modules::module::{
    Capability, CapabilitySet, ModuleRequest, ModuleResponse, ModuleTransport,
};

/// A transport whose only job is to record what reached it. `DbInsert` is
/// "allowed" (meaning the gate let it through); everything else errors so we
/// can detect an unexpected forward.
struct RecordingTransport {
    hits: std::sync::Arc<std::sync::Mutex<Vec<ModuleRequest>>>,
}

impl ModuleTransport for RecordingTransport {
    fn dispatch(&self, req: ModuleRequest) -> Result<ModuleResponse, String> {
        self.hits.lock().unwrap().push(req.clone());
        match req {
            ModuleRequest::DbInsert { .. } => Ok(ModuleResponse::RowId(1)),
            ModuleRequest::ConfigGet { .. } => Ok(ModuleResponse::Value(None)),
            _ => Err("unexpected request".into()),
        }
    }
}

fn gate_with(
    caps: &[Capability],
) -> (
    CapabilityGate,
    std::sync::Arc<std::sync::Mutex<Vec<ModuleRequest>>>,
) {
    let hits = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
    let inner: std::sync::Arc<dyn ModuleTransport + Send + Sync> =
        std::sync::Arc::new(RecordingTransport { hits: hits.clone() });
    let gate = CapabilityGate::new(inner, CapabilitySet::from_declared(caps));
    (gate, hits)
}

#[test]
fn denies_undeclared_capability() {
    let (gate, hits) = gate_with(&[Capability::DbRead]);
    // The module lacks DbWrite; the gate must refuse before the inner transport
    // ever sees it.
    let res = gate.dispatch(ModuleRequest::DbInsert {
        table: "t".into(),
        values: Default::default(),
    });
    assert!(res.is_err(), "undeclared DbWrite must be denied");
    assert!(
        hits.lock().unwrap().is_empty(),
        "inner transport must not be reached on denial"
    );
}

#[test]
fn allows_declared_capability() {
    let (gate, hits) = gate_with(&[Capability::DbWrite]);
    let res = gate
        .dispatch(ModuleRequest::DbInsert {
            table: "t".into(),
            values: Default::default(),
        })
        .expect("declared DbWrite must be allowed");
    assert!(matches!(res, ModuleResponse::RowId(1)));
    assert_eq!(hits.lock().unwrap().len(), 1);
}

#[test]
fn can_reflects_capability_set() {
    let (gate, _) = gate_with(&[Capability::Emit]);
    let allowed = match gate.dispatch(ModuleRequest::Can(Capability::Emit)).unwrap() {
        ModuleResponse::Allowed(b) => b,
        _ => panic!("Can must answer Allowed"),
    };
    assert!(allowed);
    let denied = match gate
        .dispatch(ModuleRequest::Can(Capability::DbWrite))
        .unwrap()
    {
        ModuleResponse::Allowed(b) => b,
        _ => panic!("Can must answer Allowed"),
    };
    assert!(!denied);
}

#[test]
fn grant_all_allows_everything() {
    let (gate, _) = gate_with(&[Capability::All]);
    assert!(matches!(
        gate.dispatch(ModuleRequest::DbInsert {
            table: "t".into(),
            values: Default::default()
        }),
        Ok(ModuleResponse::RowId(1))
    ));
    assert!(matches!(
        gate.dispatch(ModuleRequest::Can(Capability::SchemaProvision)),
        Ok(ModuleResponse::Allowed(true))
    ));
}

#[test]
fn empty_capability_set_denies_all() {
    let (gate, _) = gate_with(&[]);
    assert!(gate
        .dispatch(ModuleRequest::DbQuery(
            master_modules::query::QueryRequest {
                table: "t".into(),
                filters: vec![],
                order_by: String::new(),
                desc: false,
                limit: 0,
                offset: 0,
            }
        ))
        .is_err());
}
