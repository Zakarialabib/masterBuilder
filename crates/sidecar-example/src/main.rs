//! Reference sidecar module binary for the Master platform (Phase F / Gate 2).
//!
//! **This file is THE copy-template for new sidecar modules.** To build a new
//! sidecar: copy this crate, rename it `master-module-<id>`, and replace the
//! `handle` match arms with your module's logic. Keep the `Ping` arm exactly as
//! written so the host heartbeat works.
//!
//! This is a *real* sidecar: it speaks the JSON-lines `ModuleRequest` /
//! `ModuleResponse` protocol that `master-modules::SidecarTransport` expects.
//! The host launches it as `master-module-sidecar_demo` (see the manifest
//! `module-manifests/sidecar_demo.json`, `mode: "sidecar"`). It has no host
//! database handle, so DB requests are refused — that is the honest boundary
//! for a sidecar that only declared `log_emit` + `config_read`.
//!
//! ## Wire protocol (JSON-lines over stdio)
//!
//! Read one `ModuleRequest` JSON object per line from stdin, write one
//! `ModuleResponse` JSON object per line to stdout. Exit on EOF.
//!
//! Externally-tagged serde enums, so each line looks like:
//!
//! ```text
//! → {"Ping":null}
//! ← {"Pong":{"protocol_version":1}}
//! → {"Log":{"level":"info","message":"hello"}}
//! ← "Ok"
//! → {"ConfigGet":{"key":"foo"}}
//! ← {"Value":{"note":"...","key":"foo"}}
//! ```
//!
//! ## Protocol versioning (Gate 2)
//!
//! The host sends `Ping` as a liveness + version handshake. A v1 sidecar MUST
//! answer `Pong { protocol_version: SIDECAR_PROTOCOL_VERSION }`. A legacy
//! sidecar that predates `Ping` simply won't produce a `Pong` line; the host
//! treats the absence of a `Pong` reply as **protocol v0** (and, in a health
//! check, as an unhealthy/legacy sidecar).

use master_modules::{ModuleRequest, ModuleResponse, SIDECAR_PROTOCOL_VERSION};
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
        // Gate 2: liveness + protocol handshake. Keep this arm in every sidecar.
        ModuleRequest::Ping => ModuleResponse::Pong {
            protocol_version: SIDECAR_PROTOCOL_VERSION,
        },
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
