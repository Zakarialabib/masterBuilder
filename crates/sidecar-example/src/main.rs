//! Reference sidecar module binary for the Master platform (Phase F).
//!
//! This is a *real* sidecar: it speaks the JSON-lines `ModuleRequest` /
//! `ModuleResponse` protocol that `master-modules::SidecarTransport` expects.
//! The host launches it as `master-module-sidecar_demo` (see the manifest
//! `module-manifests/sidecar_demo.json`, `mode: "sidecar"`). It has no host
//! database handle, so DB requests are refused — that is the honest boundary
//! for a sidecar that only declared `log_emit` + `config_read`.
//!
//! Protocol: read one `ModuleRequest` JSON object per line from stdin, write
//! one `ModuleResponse` JSON object per line to stdout. Exit on EOF.

use master_modules::{ModuleRequest, ModuleResponse};
use std::io::{self, BufRead, Write};

fn main() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();

    eprintln!("[sidecar_demo] started; reading ModuleRequest lines from stdin");
    for line in stdin.lock().lines() {
        let line = match line {
            Ok(l) => l,
            Err(_) => break,
        };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let req: ModuleRequest = match serde_json::from_str(trimmed) {
            Ok(r) => r,
            Err(e) => {
                eprintln!("[sidecar_demo] bad request: {e}");
                continue;
            }
        };
        let resp = handle(req);
        if let Ok(json) = serde_json::to_string(&resp) {
            let _ = writeln!(out, "{json}");
            let _ = out.flush();
        }
    }
    eprintln!("[sidecar_demo] stdin closed; exiting");
}

fn handle(req: ModuleRequest) -> ModuleResponse {
    match req {
        ModuleRequest::Log { level, message } => {
            eprintln!("[sidecar_demo][{level}] {message}");
            ModuleResponse::Ok
        }
        ModuleRequest::Emit { name, payload } => {
            eprintln!("[sidecar_demo] emit event {name}: {payload}");
            ModuleResponse::Ok
        }
        ModuleRequest::ConfigGet { key } => ModuleResponse::Value(Some(serde_json::json!(
            { "note": "sidecar has no host config store; echoing key", "key": key }
        ))),
        ModuleRequest::Entitlement { feature } => {
            // Sidecar declared only log_emit + config_read; deny the rest.
            let allowed = matches!(feature.as_str(), "log_emit" | "config_read");
            ModuleResponse::Allowed(allowed)
        }
        ModuleRequest::Can(_) => ModuleResponse::Allowed(false),
        ModuleRequest::DbQuery(_)
        | ModuleRequest::DbInsert { .. }
        | ModuleRequest::ProvisionSchema(_)
        | ModuleRequest::ConfigSet { .. } => {
            eprintln!("[sidecar_demo] refused request (no DB/config-write capability)");
            ModuleResponse::Unit
        }
    }
}
