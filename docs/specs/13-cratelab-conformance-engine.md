# Spec — CrateLab Active Conformance Engine & Continuous Release Gate

> **Status:** `next` (Planning and Architecture Approval)
> **Author:** CrateLab Architecture Team / Master Integration
> **Layer:** test / engine / conformance / runtime
> **Parent spec:** [`UNIFIED-CRATE-LAB-SPEC.md`](./UNIFIED-CRATE-LAB-SPEC.md) (RFC-001)

---

## 1. Overview

- **One-line purpose:** Transition CrateLab from a passive test bench (human clicks, observes) into an active, autonomous conformance engine that proposes overrides, heals runtime faults, races cross-workspace events, and gates crate releases.
- **Why it exists:** Today `cratelab` provides manifest-driven execution and UI reflection across `tv-rs`, `cctv-rs`, and `mediamaster-rs`. However, drift detection requires manual intervention, mock implementations diverge silently from physical devices, cross-workspace interactions remain untested, and golden regression checks rely on unverified human records. This specification establishes a living behavioral contract where the single manifest drives verification, property fuzzing, shadow mocking, self-healing playlists, and release gating.
- **Layer:** Conformance engine, testing harness, workspace simulator, and release gate (`crates/`, `module-manifests/`, `src/components/cratelab/`, `src/routes/CrateLab.tsx`).

---

## 2. Invariants & Guiding Principles

The engine adheres strictly to the existing core architectural invariants:

1. **Refusals are data:** A capability refusal is a first-class outcome (severity info, exit 0), never a red error or panic.
2. **Mock-first, hardware behind a toggle:** The same `CommandSink` port serves the mock fleet and a real facade; scenarios never know the difference.
3. **Deterministic chaos:** Failure injection is counter-based, zero unseeded RNG, so any failing run replays identically from a recorded seed.
4. **Zero panic:** `#![forbid(unsafe_code)]` and zero panics on any path a manifest, script, or hostile input can influence.
5. **One error vocabulary:** Everything branches on `LabError` + `Remedy`, nothing else.
6. **The UI is a renderer, not an author:** Adding a crate or capability adds zero frontend code.

---

## 3. Scope

**In scope:**
- Ten interrelated concept specifications organized across 4 evolutionary phases:
  1. *Semantic Contract Evolution*: Machine-proposed overrides with doc-derived provenance.
  2. *Property-Based Conformance*: Manifest input schema driving invariant assertions and proptest suites.
  3. *Adversarial Generative UI (Red-Team Mode)*: Boundary and hostile input injection directly from generative widget tables.
  4. *Mock Fidelity Shadow Engine*: Parallel execution of golden cassettes and mocks to flag fidelity gaps.
  5. *Golden Cassette Regression*: Checked-in, byte-identical recorded sessions replayed deterministically in CI.
  6. *Quirk Round-Trip Discovery*: Automatic extraction of model/firmware quirks from soak and fuzz campaign failures.
  7. *Remedy Autopilot*: Runner-driven execution of declared remedy playbooks with a first-class `healed` outcome.
  8. *Cross-Workspace Confluence Engine*: Event-timing fuzzing sliding millisecond offsets across shared event buses.
  9. *Federated Manifest Registry*: Sparse-index discovery and WASM adapter seams for external crates.
  10. *Provisioning Bundle Validator*: Memory-only decryption and capability claim-vs-reality verification.
- Release Gate Capstone: Unified go/no-go continuous release gate combining drift, coverage, conformance, and cassette replay.

**Out of scope:**
- Direct hardware mutation in red-team fuzzing or autonomous healing (hardware guard strictly enforced).
- Frontend bespoke widgets per crate (the UI remains purely manifest-driven).
- Breaking existing `master-modules` deserialization formats (all schema extensions are strictly additive).

---

## 4. Status & Checklist

> **Status:** `next` — Architectural concept specification approved.

- [x] Initial CrateLab UI foundation (`CapabilityHeatmap`, `CommandBench`, `LimitFuzzer`, `ScenarioComposer`, `EventStream` in `src/components/cratelab/`)
- [x] Universal Crate Architecture specification (`UNIFIED-CRATE-LAB-SPEC.md`)
- [x] Multi-crate manifest integration (`tv.json`, `cctv.json`, `mediamaster.json`)
- [ ] **Phase A — Extend the contract**
  - [ ] Concept 1: Semantic Contract Evolution (drafted override patches from crate doc comments)
  - [ ] Concept 2: Property-Based Conformance (type-directed proptest harness per command)
  - [ ] Concept 3: Adversarial Generative UI (Red-Team Mode toggle on form widgets)
- [ ] **Phase B — Close the fidelity gap**
  - [ ] Concept 5: Golden Cassette Regression format & CI replay runner
  - [ ] Concept 4: Mock Fidelity Shadow Engine & gap analysis reports
  - [ ] Concept 6: Quirk Round-Trip Discovery engine & candidate quirk emitter
- [ ] **Phase C — Resilience & emergence**
  - [ ] Concept 7: Remedy Autopilot (healing playbooks block in manifests + `healed` state)
  - [ ] Concept 8: Cross-Workspace Confluence Engine (event-timing fuzzing & digital twin)
- [ ] **Phase D — Ecosystem & continuous release gate**
  - [ ] Concept 9: Federated Manifest Registry & WASM adapter seam
  - [ ] Concept 10: Provisioning Bundle Validator (in-memory decrypt + claim verification)
  - [ ] Continuous Conformance Release Gate capstone CLI and CI integration

---

## 5. The Ten Concept Specifications

### Concept 1: Semantic Contract Evolution
- **Thesis:** When the crate's surface changes, cratelab doesn't just warn about drift — it drafts the fix.
- **Merges:** Drift detection + generated/override split + LLM-assisted override authoring.
- **Problem:** Today `manifest_behind` is a banner a human must act on. Overrides are hand-written, so they rot as fast as the prose they replace.
- **Mechanism:** When the generator detects a new variant or changed signature, cratelab produces a *proposed override* — inferred risk level, suggested mock strategy, and a drafted `why` — drawn from the crate's doc comments. A human reviews and commits. The machine proposes; the artifact discipline disposes.
- **Consumes → Produces:** Generated-layer diff + crate docs → a reviewable override patch with provenance.
- **Success criterion:** A new `CommandId` variant goes from "drift banner" to "merged, covered override" with a human touching only the approve button.
- **Depends on:** The generator binary, the drift vocabulary, the override `why` convention.
- **Risk & Mitigation:** Auto-drafted `why` sounding plausible but incorrect. *Mitigation:* Drafts are advisory, never written to `generated/`, and linter warns on any override lacking a human-edited `why`.

---

### Concept 2: Property-Based Conformance
- **Thesis:** The input schema is already a generator; pair it with invariants and every command gets a free proptest suite, forever.
- **Merges:** The small `input` schema dialect + conformance tiers + type-directed input generation.
- **Problem:** Argument handling is where panics hide, and hand-written tests only cover the values someone happened to think of.
- **Mechanism:** Each command's declared input fields drive type-directed generation (half in-range, half deliberately hostile). Declared invariants — e.g. *idempotent means two calls with the same key give the same result* — become assertions. The zero-panic rule becomes an executable property rather than a README promise.
- **Consumes → Produces:** `input` schema + invariant flags → a standing per-command property suite and its violations.
- **Success criterion:** Any command marked `must`-tier has its invariants exercised on every run, and a panic on hostile input fails the ledger rather than crashing.
- **Depends on:** Fuzzing type-strategy, conformance tier metadata.
- **Risk & Mitigation:** Invariant noise (flaky failures that are really correct refusals). *Mitigation:* Refusals are classified before assertion; a typed refusal passes the property.

---

### Concept 3: Adversarial Generative UI (Red-Team Mode)
- **Thesis:** The same widget table that renders a happy-path form can render an attacker.
- **Merges:** Generative widget table + type-directed fuzzing + `FieldSpec` bounds.
- **Problem:** The UI is currently a happy-path surface; fuzzing lives in a separate panel, so the two never meet.
- **Mechanism:** A toggle turns each generated form adversarial: it reads each field's min/max/pattern/enum and emits boundary values, one-past-bound, and hostile strings on invoke. The panel draws a live resilience readout — which inputs produced a graceful refusal (good) versus an internal error (a bug).
- **Consumes → Produces:** Rendered `FieldSpec` → adversarial invocations + a per-widget resilience status.
- **Success criterion:** An operator can click through a command's hostile envelope and see, at a glance, that every refusal is typed and no input panics.
- **Depends on:** Generative form, error inspector, fuzzing generation rules.
- **Risk & Mitigation:** Hostile input sent against armed physical hardware. *Mitigation:* Red-Team Mode is mock/replay-only; the hardware guard unconditionally refuses hostile execution on live hardware.

---

### Concept 4: Mock Fidelity Shadow Engine
- **Thesis:** The mock fleet should be measured against reality, and the gap should close itself.
- **Merges:** Golden cassettes + replay adapter + coverage ledger + mock strategies.
- **Problem:** Mocks are hand-authored and silently drift from real hardware. A mock that always succeeds hides exactly the error paths the lab exists to exercise.
- **Mechanism:** Run a recorded hardware cassette and the current mock in parallel; compare outcomes per command. Where they disagree — mock says success, hardware says `PtzDisabled` — cratelab flags a **fidelity gap** and drafts a mock patch (a new when/then rule) that brings the mock in line with the recording.
- **Consumes → Produces:** A cassette + live mock → fidelity report + proposed mock override.
- **Success criterion:** A measurable "mock fidelity" score per workspace, and gaps convertible to patches with one review.
- **Depends on:** Record/replay cassettes, override merge, ledger.
- **Risk & Mitigation:** Over-fitting the mock to one specific device's recording. *Mitigation:* Patches are per-device-class, and the gap report names the single device it originated from.

---

### Concept 5: Golden Cassette Regression
- **Thesis:** Real-hardware behavior becomes a checked-in artifact that fails loudly on change.
- **Merges:** Recording adapter + replay adapter + CI runner.
- **Problem:** "It worked on the TV in the office" is not reproducible, and hardware-verified results live in an empty markdown table.
- **Mechanism:** Record a hardware session once into a cassette. Every CI run replays it — no hardware, no network, byte-identical. A behavior change in the crate under test shows up as a replay mismatch, and the previously-empty hardware-results table fills itself from the cassette.
- **Consumes → Produces:** One recorded session → durable regression artifact + populated hardware-verified column.
- **Success criterion:** A crate change that alters a recorded interaction fails CI on replay, and capability rows gain real `hw_verified` entries without transcription.
- **Depends on:** Cassette format, manifest version pinning (replay must refuse a changed manifest).
- **Risk & Mitigation:** Cassettes going stale relative to manifest evolutions. *Mitigation:* Cassette stores manifest version checksums and refuses replay across mismatches.

---

### Concept 6: Quirk Round-Trip Discovery
- **Thesis:** The lab can find the quirks the workspaces currently hand-maintain.
- **Merges:** Quirks vocabulary + fuzz campaigns + coverage ledger.
- **Problem:** Quirk tables (a command failing only on a specific model/firmware pair) are written by hand after someone encounters failure in the field.
- **Mechanism:** During fuzz and soak runs, cratelab monitors for a command that fails only under a specific `(device, vendor, firmware)` combination. That signature becomes a candidate quirk row, emitted as a ready-to-paste override. The round-trip is complete: quirks inform the mock, and the mock's failures propose new quirks.
- **Consumes → Produces:** Fuzz/soak outcomes keyed by device identity → candidate quirk rows.
- **Success criterion:** A reproducible, device-specific failure surfaces as a proposed quirk with its reproducing seed attached.
- **Depends on:** Deterministic chaos, device fixtures carrying model/firmware metadata.
- **Risk & Mitigation:** Mistaking a transient network hiccup for a quirk. *Mitigation:* A candidate must reproduce deterministically across multiple replays before it is proposed.

---

### Concept 7: Remedy Autopilot (Self-Healing Playlists)
- **Thesis:** Errors already carry a routing table; the runner should be able to follow it.
- **Merges:** `Remedy` vocabulary + playlist runner + error taxonomy.
- **Problem:** Today a `Remedy` is displayed to a human. The lab proves the crate fails correctly but never proves the *system* recovers correctly.
- **Mechanism:** When a step fails, the runner intercepts the `Remedy`. If a healing playbook is declared for that remedy, the runner executes it (re-auth, back-off, re-provision) and retries the step. The coverage ledger gains a new cell state — **healed** — alongside pass/refused/failed.
- **Consumes → Produces:** A failed step + declared remedy playbooks → a healed or escalated outcome.
- **Success criterion:** A playlist seeded with deliberate `AuthFailed` and `Offline` faults passes because the runner heals them, and coverage reports healing as a distinct, countable state.
- **Depends on:** Remedy vocabulary as data, playlist runner, healing playbooks block declared in manifests.
- **Risk & Mitigation:** An autopilot retrying a genuinely destructive step. *Mitigation:* Healing never re-arms a destructive command; it can heal `safe`/`mutating` operations only, and escalation terminates at the hardware guard.

---

### Concept 8: Cross-Workspace Confluence Engine
- **Thesis:** The interesting bugs live between workspaces, and no single-crate suite can express them.
- **Merges:** Confluence scenarios + workspace-agnostic event bus + digital twin + deterministic chaos.
- **Problem:** A sensor event that ducks audio, which must *not* wake a panel a camera already quarantined — that invariant spans three manifests and dies in any per-crate test.
- **Mechanism:** Because the bus is workspace-agnostic, confluence is a playlist rather than an architecture overhaul. The engine extends this into **event-timing fuzzing**: it slides the millisecond offset between cross-workspace events under a seeded generator, hunting the race where a reconciler misreads a delayed quarantine as a panel fault. A recorded-cassette-driven mock fleet becomes a standing, scrubbable digital twin of the whole facility.
- **Consumes → Produces:** Multiple manifests + seeded event offsets → cross-workspace timelines and the minimal offset that violates an invariant.
- **Success criterion:** A reproducible cross-crate race is discovered and replayed from a printed seed, and a named invariant (e.g., the one-action-per-hour rule) holds across a simulated 24-hour multi-device run.
- **Depends on:** Shared bus, deterministic clock/chaos, at least two loaded manifests.
- **Risk & Mitigation:** Combinatorial explosion of event orderings. *Mitigation:* Seeded, shrinkable campaigns that isolate and report minimal reproducing offsets.

---

### Concept 9: Federated Manifest Registry
- **Thesis:** cratelab stops being a bench for three workspaces and becomes a bench for any workspace.
- **Merges:** Manifest registry + sparse-index discovery + WASM adapter seam.
- **Problem:** Adoption today requires manually wiring a new workspace into the lab.
- **Mechanism:** Manifests publish to a lightweight index so any Rust crate can be adopted by dropping a manifest in; the lab becomes generic and the current three workspaces are its first tenants. A WASM adapter seam lets a vendor ship a simulator without cratelab depending directly on their crate — keeping seams clean and dependency graphs acyclic.
- **Consumes → Produces:** Published manifest (+ optional WASM simulator) → a newly testable workspace with generated UI and coverage.
- **Success criterion:** A crate cratelab has never seen becomes invocable, coverable, and fuzzable with zero lab source modifications.
- **Depends on:** Stable manifest schema, discovery infrastructure, adapter trait.
- **Risk & Mitigation:** Third-party manifests failing to uphold lab invariants. *Mitigation:* Registry manifests undergo identical validation and refusal discipline as first-party manifests.

---

### Concept 10: Provisioning Bundle Validator
- **Thesis:** The installer's worst moment — a bundle that decrypts but the backend refuses — becomes a panel.
- **Merges:** Provisioning bundle format + encrypted auth envelopes + error taxonomy.
- **Problem:** Workspaces ship provisioning bundles and encrypted auth envelopes; mismatches between what a bundle claims and what a backend accepts are discovered in the field.
- **Mechanism:** A dedicated surface loads a bundle, decrypts in memory, and reports gaps: *"this bundle claims a capability the target backend refuses."* Secrets stay redacted end-to-end, matching the zeroized-secrets discipline of the crates.
- **Consumes → Produces:** Provisioning bundle + target backend capability set → claim-versus-reality report.
- **Success criterion:** A bundle/backend mismatch is reported as a typed, remediable error prior to deployment, never as a field failure.
- **Depends on:** Capability sets, error vocabulary, secret redaction.
- **Risk & Mitigation:** Handling live credentials in a bench. *Mitigation:* Decrypt-in-memory only, redaction strictly enforced, and panel is mock-backed until explicitly armed.

---

## 6. Sequencing & Phase Plan

The concepts compose sequentially into an **integration capstone**: a **Continuous Conformance Release Gate**, where drift + coverage + conformance + cassette-replay all feed a single go/no-go decision on publish.

| Phase | Concepts Included | Rationale | Exit Signal |
|---|---|---|---|
| **Phase A — Extend the contract** | 1 (Semantic Evolution), 2 (Property Conformance), 3 (Red-Team UI) | Builds directly on manifest, fuzzing, and UI already present; low risk, high immediate leverage | Drift becomes a reviewable patch; every `must`-tier command runs live properties |
| **Phase B — Close the fidelity gap** | 5 (Golden Cassette), 4 (Shadow Engine), 6 (Quirk Round-Trip) | Cassettes must exist before the shadow engine can measure mocks against them | Measurable mock-fidelity score per workspace; hardware results auto-populated |
| **Phase C — Resilience & emergence** | 7 (Remedy Autopilot), 8 (Confluence Engine) | Depends on the remedy vocabulary and shared bus being data | Seeded cross-workspace race reproduced; healing counted as first-class coverage |
| **Phase D — Ecosystem & gate** | 9 (Federated Registry), 10 (Provisioning Validator), Release Gate Capstone | Depends on a stable schema and upstream CI signals | Unknown crate adopted with zero lab code changes; publishing gated on conformance |

---

## 7. Strategic Decisions & Autonomy Boundaries

1. **Autonomous Action Boundaries:** Propose freely across all operations; execute autonomous healing only on `safe` or `mutating` commands; never perform automated actions on `destructive` commands; never cross the hardware guard.
2. **Ledger as Single Source of Truth:** `healed`, `fidelity_gap`, and `quirk_candidate` are first-class, diffable states within the coverage ledger.
3. **Advisory Model Integration:** AI assistance in Semantic Contract Evolution remains strictly advisory, never directly writes to `generated/`, and requires an explicit human-authored `why` field.
4. **Initial Confluence Anchor:** The `sensor → audio ducking → panel state` multi-crate pipeline serves as the primary multi-crate reference fixture.
5. **Release Gate Progression:** The Conformance Release Gate begins as a CI reporting step (PR comments) and graduates to a strict blocking gate once signal reliability is verified.

---

## 8. Technical Sheet

| Kind | Name (convention) | Notes |
|------|-------------------|-------|
| Spec File | `13-cratelab-conformance-engine.md` | Located in `docs/specs/` |
| Manifest Schema | `module-manifests/*.json` | Extended with `healing_playbooks`, `invariants` |
| Route | `src/routes/CrateLab.tsx` | Hub for command bench, heatmap, fuzzer, scenarios |
| Components | `src/components/cratelab/*.tsx` | Modular UI renderers driven solely by manifests |
| Core Rust Types | `crates/modules/src/` | Invariant enforcement, capability matrix, error types |
| Error Taxonomy | `LabError` + `Remedy` | Universal error mapping with structured remediation |

---

## 9. References

- [`UNIFIED-CRATE-LAB-SPEC.md`](./UNIFIED-CRATE-LAB-SPEC.md) (RFC-001 Unified Crate Architecture)
- [`01-module-system.md`](./01-module-system.md) (Module lifecycle and capabilities)
- [`06-automation-engine.md`](./06-automation-engine.md) (Event bus and automation choreography)
- [`docs/INDEX.md`](../INDEX.md) & [`docs/ROADMAP.md`](../ROADMAP.md)
