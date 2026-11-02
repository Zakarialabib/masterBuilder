# RFC-001: Unified Crate Architecture & Lab Engine Specification (CrateLab)

- **Status**: Proposed / Approved Reference
- **Target Ecosystems**: `tv-rs`, `cctv-rs`, `mediamaster-rs`
- **Host Platform**: Master Tauri v2 / Webview Architecture
- **Date**: 2026-07-14

---

## 1. Executive Summary & Problem Statement

`tv-rs` (14 crates), `cctv-rs` (11 crates), and `mediamaster-rs` (9 crates) currently provide high-integrity, zero-panic, pure-Rust implementations for television control, CCTV streaming, and media hardware bridging. However, each ecosystem developed slightly different trait definitions, error handling styles, and manifest structures:

1. **Fragmentation of Surface Abstraction**: `tv-rs` utilizes `DeviceHandle` and `CommandId` with confidence-tagged power states; `cctv-rs` defines `CameraBackend` with driver registration and zone configs; `mediamaster-rs` centers around `EventBus`, `AudioSource`, `AsyncSensor`, and `CapsMatrix`.
2. **Missing Inter-Crate Synergy**: In real installations (signage, surveillance, smart venues), events from CCTV (motion, line crossing) trigger display actions (wake TV, switch input to RTSP, display alerts) and audio modifications (duck background music, mix paging channel). Testing these end-to-end currently requires ad-hoc integration scripts.
3. **Absence of Declarative Testability**: Hardware-in-the-Loop (HIL) and mock testing rely on disconnected test runners rather than a unified UI where commands, limits, events, and fault injections can be executed, benchmarked, and fuzzed interactively.

This specification unifies all three workspaces under a cohesive **Unified Crate Architecture (UCA)** and defines the **CrateLab** manifest-driven test engine.

---

## 2. Core Architectural Pillars

All unified crates must adhere to the following non-negotiable invariants:

### A. Zero Unsafe & Zero Panic Invariant
- `#![forbid(unsafe_code)]` on every crate root.
- Zero calls to `unwrap()`, `expect()`, `panic!()`, or `unimplemented!()` in library code.
- Missing capabilities or invalid state transitions return typed errors (`Unsupported`, `InvalidState`).

### B. Two-Tier Workspace Structure
Every workspace must strictly isolate pure models from async I/O:
1. **Tier 1 (Core)**: `#![no_std] + alloc` pure domain model (e.g. `tv-rs-core`, `cctv-core`, `mediamaster-core`). Contains traits, types, error taxonomy, state machines, and mock harnesses. **Zero Tokio, zero socket I/O.**
2. **Tier 2 (Adapters / Facade / Agent)**: Tokio-based I/O implementations, protocol parsers (RTSP, SSDP, WS-Discovery, ONVIF SOAP, SSAP), network pools, and reconciliation loops (`tv-rs-agent`, `cctv-agent`, `mediamaster-agent`).

---

## 3. Universal Trait & Interface Contracts

To enable seamless inter-operation and dynamic UI reflection in CrateLab, each crate must implement the following universal abstractions:

### A. Universal Dispatch (`UniversalFacade`)
Every crate exposes an aggregate facade implementing the universal command dispatcher:

```rust
use async_trait::async_trait;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct DeviceId(pub String);

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct CommandId(pub String);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandPayload(pub serde_json::Value);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    pub success: bool,
    pub latency_ms: u64,
    pub payload: serde_json::Value,
    pub confidence: ConfidenceLevel,
}

#[async_trait]
pub trait UniversalFacade: Send + Sync {
    /// Discovers local or virtual hardware entities.
    async fn discover(&self, timeout_ms: u64) -> Result<Vec<DiscoveredEntity>, UniversalError>;

    /// Dispatches a typed command to an attached entity.
    async fn execute(
        &self,
        device_id: &DeviceId,
        command: CommandId,
        args: CommandPayload,
    ) -> Result<ExecutionResult, UniversalError>;

    /// Inquires the live capability set of a device.
    async fn query_capabilities(&self, device_id: &DeviceId) -> CapabilityMatrix;
}
```

### B. Confidence Tagging (`ConfidenceLevel`)
Reflecting the real-world uncertainty of network and hardware probing (first established in `tv-rs`):

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ConfidenceLevel {
    /// Directly confirmed over established protocol session (e.g. WebSocket, authenticated API).
    High,
    /// Probed indirectly via heuristics (e.g. TCP port open, SSDP response, ping).
    Inferred,
    /// Refused by hardware / driver as unsupported.
    Refused,
    /// Model or firmware quirk prevents this capability.
    QuirkRestricted,
    /// State unknown or pending probe.
    Unknown,
}
```

### C. Standardized Error Taxonomy (`UniversalError`)
Every domain error (`TvError`, `CameraError`, `MediaError`) maps deterministically to a universal error taxonomy:

```rust
#[derive(Debug, Clone, Serialize, Deserialize, thiserror::Error)]
pub enum UniversalError {
    #[error("Device not found: {0}")]
    NotFound(String),

    #[error("Authentication failed: {0}")]
    AuthFailed(String),

    #[error("Command timeout after {0}ms")]
    Timeout(u64),

    #[error("Capability unsupported by target entity: {0}")]
    Unsupported(String),

    #[error("Stream or bandwidth budget exhausted: {0}")]
    BudgetExhausted(String),

    #[error("Rate limit exceeded: retry after {retry_after_ms}ms")]
    RateLimited { retry_after_ms: u64 },

    #[error("Protocol error: {0}")]
    Protocol(String),

    #[error("Firmware quirk conflict: {0}")]
    QuirkConflict(String),
}
```

---

## 4. The CrateLab Manifest Schema

The CrateLab engine discovers and executes tests dynamically based on JSON manifests located under `module-manifests/*.json`.

```json
{
  "id": "crate_identifier",
  "name": "Crate Display Name",
  "version": "1.0.0",
  "description": "Crate description and capabilities",
  "facade": "crate_name::Facade",
  "classification": "core | integration | optional",
  "capabilities": [
    {
      "id": "power",
      "label": "Power Control (On/Off/Standby)",
      "default_confidence": "High"
    }
  ],
  "commands": [
    {
      "id": "power_on",
      "label": "Power On",
      "category": "Power",
      "idempotent": true,
      "timeout_ms": 3000,
      "params": [
        {
          "name": "method",
          "label": "Wake Method",
          "type": "select",
          "options": ["magic_packet_wol", "websocket", "hdmi_cec"],
          "default": "websocket"
        }
      ],
      "returns": {
        "type": "object",
        "description": "Updated power state and observation confidence"
      }
    }
  ],
  "events": [
    {
      "name": "device:state_changed",
      "direction": "publishes",
      "description": "Fired when power or telemetry changes",
      "sample_payload": { "state": "On", "source": "HDMI1" }
    }
  ],
  "limits": {
    "max_concurrent_connections": 16,
    "max_buffer_size_mb": 64,
    "command_rate_limit_per_sec": 10,
    "max_zones": 8
  },
  "quirks": [
    {
      "model_match": "Samsung Q60*",
      "issue": "Cold standby disables port 8002",
      "workaround": "Issue Wake-on-LAN before WebSocket handshake"
    }
  ]
}
```

---

## 5. Cross-Crate Scenario Choreography

CrateLab allows composing multi-crate test scenarios defined as JSON state machines or Rhai scripts:

```json
{
  "id": "scenario_intruder_alert",
  "name": "Surveillance Motion Alert to Display & Audio Paging",
  "steps": [
    {
      "id": "step_1",
      "crate": "cctv",
      "action": "inject_event",
      "target": "camera:motion",
      "payload": { "camera_id": "cam-entrance", "zone": "doorstep", "confidence": 0.94 }
    },
    {
      "id": "step_2",
      "crate": "tv",
      "action": "execute_command",
      "command": "power_on",
      "device_id": "tv-lobby-01",
      "params": { "method": "websocket" }
    },
    {
      "id": "step_3",
      "crate": "tv",
      "action": "execute_command",
      "command": "switch_input",
      "device_id": "tv-lobby-01",
      "params": { "input": "RTSP_STREAM_1" }
    },
    {
      "id": "step_4",
      "crate": "mediamaster",
      "action": "execute_command",
      "command": "duck_audio",
      "params": { "zone": "lobby", "attenuation_db": -24, "fade_ms": 300 }
    }
  ]
}
```

---

## 6. Verification and Fault-Injection Harness

CrateLab tests invariants under adversarial simulations:
1. **Network Chaos**: Artificial latency injection, drop rates, and packet corruptions.
2. **Quota Exhaustion**: Saturating RTSP streams or audio mixing buffers to ensure `BudgetExhausted` is returned and no memory leak or panic occurs.
3. **Quirk Verification**: Verifying that known defects declared in `quirks` automatically engage corrective ladders without human intervention.
