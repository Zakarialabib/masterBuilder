# AI Suite — Master Catalog (Unified)

> **One module. Every scenario.** Remote/cloud LLMs, on-device local inference
> (ONNX / Candle), and retrieval-augmented generation (RAG) are NOT three modules.
> They are **three scenarios selected by a single AI router** inside one `ai_suite`
> module. This catalog is the authoritative reference for AI in the whole workspace:
> `masterBuilder` (shared core), `Simple-Signage`, and `smeMaster`.
>
> Companion manifest: `masterBuilder/catalog/ai_suite.json`
> Decision note: `masterBuilder/AI-MODULE-DECISION.md`

---

## 0. Why one module, not a catalog of AI modules

You asked why there should be "a catalog of modules" when there should be **only one
handling different scenarios**. You are right. The mental model that prevents confusion:

- **A *module* is a unit of install/boot/lifecycle** (it declares tables, events,
  config, capabilities, feature flags). There is exactly **one** AI module:
  `ai_suite`.
- **A *scenario* is a runtime mode the module can be asked to perform** (cloud LLM,
  local inference, RAG). Scenarios are selected by the router — they are data/config,
  not separate installs.
- The reason you saw fragments (`ai`, `ai_gateway`, `ai_local`, `module-manifests/ai.json`)
  is historical: cloud and local started as separate Rust crates and separate manifests.
  They are now unified under `ai_suite`. The catalog/{module-manifests} files are
  **declaration surfaces** of the SAME module, not different modules. See
  `AI-MODULE-DECISION.md`.

So: **one AI module, one manifest family (`ai_suite`), many scenarios documented below.**

---

## 1. Taxonomy — the three scenarios

| Scenario | What it does | Ships data off-device? | Primary code | Gate |
| --- | --- | --- | --- | --- |
| **Cloud / Remote LLM** | Text + chat completion, streaming, image/layout prompt generation | Yes (to provider) | `ai` + `ai_gateway` (Rust), `src/core/ai` (TS) | `enable_ai` + `enable_ai_cloud` |
| **On-Device Local Inference** | YOLO detection, content-guard NSFW, background removal | **No** | `ai_local` (Rust), `useLocalAiEngine` (TS) | `enable_ai` + `enable_detection_models` |
| **RAG** | Embeddings + vector retrieval for grounded answers | Depends (provider emb. → yes; Rust BGE → no) | `embeddingService` + `ragContext` (TS), candle BGE (Rust) | `enable_ai` + `rag_enabled` |

A request does not "belong" to a fixed module — the **router** picks the scenario per
call based on (a) feature flags, (b) what backend is compiled/available, (c) the
`preferLocal`/`local_first` toggle. Details in §6.

---

## 2. Scenario A — Cloud / Remote LLM

### 2.1 Providers (8, unified by `AiProviderClient`)

| Provider | Class | Endpoint | Notes |
| --- | --- | --- | --- |
| Claude | Cloud (Anthropic) | `api.anthropic.com` | `@anthropic-ai/sdk`; model `claude-haiku-4-5` default |
| OpenAI | Cloud | `api.openai.com/v1` | `openai` SDK; GPT-4o / 4.1 family |
| Gemini | Cloud (Google) | `generativelanguage.googleapis.com` | `google-genai` SDK |
| Copilot | Cloud (GitHub) | Copilot proxy | OpenAI models via Copilot token |
| **Ollama** | Self-hosted server | `http://localhost:11434` | OpenAI-compatible; no API key |
| **LM Studio** | Self-hosted server | `http://localhost:1234` | OpenAI-compatible; chat + `/v1/embeddings` |
| **OpenRouter** | Aggregator | `openrouter.ai/api/v1` | 100s of models behind one key (smeMaster only) |
| **Custom** | Any OpenAI-compatible | user base URL | BYO endpoint + key |

> Local servers (Ollama/LM Studio) and OpenRouter/Custom are the **bridge** to
> on-device/cheap LLM usage: they speak the OpenAI chat/embeddings protocol, so the
> same `complete()` / `getEmbeddings()` client code serves cloud and "my laptop".

### 2.2 Facade (frontend, TS)

`src/core/ai/aiService.ts` exposes `callAi(systemPrompt, userContent)` →
`providerManager.getActiveProvider().complete(req)`. `providerFactory.ts` is the
registry; `providerManager.ts` resolves the active provider (cached, with model +
language key). Each adapter implements `AiProviderClient { complete, testConnection,
getEmbeddings? }`.

### 2.3 Gateway (Rust)

`src-tauri/src/ai/mod.rs` commands (`ai_generate_content`, `llm_generate`,
`llm_generate_stream`) delegate to `ai_gateway::gateway_chat` — a live
OpenAI-compatible chat-completions call. `ai_gateway` normalizes provider differences
so the rest of the app never sees Anthropic-vs-OpenAI differences.

### 2.4 Models (current defaults)

`types.ts` `DEFAULT_MODELS`: claude `claude-haiku-4-5-20251001`, openai `gpt-4o-mini`,
gemini `gemini-2.5-flash-preview-05-20`, ollama `llama3.2`, copilot `openai/gpt-4o-mini`,
openrouter `openai/gpt-4o-mini`. `PROVIDER_MODELS` enumerates selectable options per
provider.

---

## 3. Scenario B — On-Device Local Inference

This is the part most often confused with "a separate local-AI module." It is a
**scenario** of `ai_suite`, implemented in `src-tauri/src/ai_local/`.

### 3.1 Backend registry (the key abstraction)

`ai_local/backend.rs` defines `InferenceBackend` (trait) + `BackendPreference`
(`auto | onnx | candle`). `ai_local/registry.rs` holds a singleton `BackendRegistry`;
`select_or_fallback(preference)` picks the best *compiled-in + runtime-available*
backend. This is exactly your "one thing handling different scenarios" idea, applied
to inference engines.

| Backend | Engine | Cargo feature | Priority | Accel |
| --- | --- | --- | --- | --- |
| **ONNX** (`onnx.rs`) | ONNX Runtime (`ort`) | `local-ai` | 40 (CPU) / 80 (DirectML) | CPU, DirectML |
| **Candle** (`candle.rs`) | Candle ML (`candle-core/-nn/-transformers`) | `candle-ai` | 60 (CPU) / 100 (GPU) | CUDA, Metal, CPU |

Candle auto-detects device: `cuda_if_available(0) → new_metal(0) → Cpu`. The registry
prefers the higher-priority available backend, so **GPU Candle beats CPU ONNX
automatically** when both are compiled in.

### 3.2 Tasks implemented

- **YOLO object detection** — `ai_local_infer_yolo` → `infer_yolo`. Models:
  `yolov8n`/`yolov8s` (COCO), `yolo11n.onnx` (well-known default in `onnx.rs`).
- **Content-guard (NSFW) classification** — `classify_content_guard` →
  `classify_content`. Honest failure: missing model → `mode:"model_unavailable"`,
  never silently `allowed`.
- **Background removal** — `local_ai_background_removal` → `background_removal`
  (BiRefNet RMBG-1.4, `rmbg_1.4.onnx`).
- **Model management** — `local_list_models`, `local_load_model`,
  `local_ai_download_model` (HuggingFace Hub `repo_id`/`hf_filename` + legacy URL),
  `local_ai_engine_status`, `local_ai_set_engine_enabled`, `local_ai_set_backend`,
  `local_ai_get_backend`.

### 3.3 Well-known models (`WELL_KNOWN_MODELS`)

`yolov8n-coco` (6 MB), `yolov8s-coco` (22 MB), `content-guard` (NSFW, no public URL —
bring your own `content_guard.onnx`), `rmbg-bria-1.4` (BiRefNet, 170 MB,
`briaai/RMBG-1.4`). Models resolved from `SIGNAGE_AI_MODELS_DIR` (default `models/`),
with env overrides `SIGNAGE_YOLO_MODEL` / `SIGNAGE_CONTENT_GUARD_MODEL`.

### 3.4 Engines — broader landscape (research grounding)

The two engines compiled today are **ONNX Runtime** and **Candle**. The local-AI
ecosystem is wider; the catalog records the neighbours so future backends slot into
the same `InferenceBackend` trait:

| Engine | Lang | Role | Adds to registry as |
| --- | --- | --- | --- |
| **ONNX Runtime** (`ort`) | C++/Rust bindings | Runs `.onnx` models; vision + small LLMs; DirectML GPU | `onnx` (today) |
| **Candle** | Pure Rust | Runs `.safetensors`; LLM + vision; CUDA/Metal/CPU | `candle` (today) |
| **llama.cpp** (`llama_cpp` / `llama-cpp-rs`) | C++/Rust | GGUF LLM inference, CPU+GPU, widest model support, mobile-friendly | candidate `llama_cpp` |
| **whisper.cpp** | C++ | Local speech-to-text (`.bin` models) | candidate `whisper` (transcription scenario) |
| **ORT + DirectML / CoreML** | — | Hardware-accelerated ONNX on Windows/macOS | accel variant of `onnx` |
| **WebGPU (wgpu / ort webgpu)** | Rust/WASM | Cross-platform GPU without native drivers | candidate `webgpu` |
| **GGML/GGUF loaders** | — | Quantized LLMs for low-RAM devices | via `llama_cpp` |

> Decision record: the project chose **ONNX + Candle** because (1) `.onnx` covers
> YOLO/content-guard/bg-removal vision models today, and (2) Candle keeps the LLM path
> in pure Rust (no C++ toolchain, smaller attack surface). `llama.cpp`/GGUF is the
> natural next backend for larger on-device LLMs — it would implement `InferenceBackend`
> like the others, no new module.

### 3.5 Sidecar (planned evolution — still ONE module)

`docs/specs/AI_SIDECAR.md` proposes moving in-process ONNX/Candle into a
**child process** (`signage-ai-sidecar`, localhost HTTP) for process isolation,
independent updates, and a ~150–400 MB smaller main binary. This is an **internal
deployment change**, not a new module: the `local_ai_*` IPC surface and
`ai_suite` manifest stay identical; only the backend implementation moves behind the
same `InferenceBackend` trait. New flags `enable_ai_sidecar`, `enable_ai_local_first`,
`enable_ai_cloud` refine *routing*, not module count.

---

## 4. Scenario C — RAG (Retrieval-Augmented Generation)

RAG = embeddings + vector store, used to answer **grounded** questions over your own
data (inbox, docs, knowledge).

### 4.1 Embedding sources (same `getEmbeddings?` interface)

1. **Provider embeddings** — LM Studio / Ollama / OpenAI-compatible `/v1/embeddings`
   (`embeddingService.getProviderEmbedding`). Lets you test RAG with **zero model
   download**.
2. **Rust Candle BGE-small** — offline, on-device (`embeddingService` falls back to the
   Rust backend when the provider has no embeddings). No data leaves the device.

### 4.2 Vector store

- **Simple-Signage**: LanceDB vector store for RAG index + document parsing (PDF,
  DOCX, XLSX).
- **smeMaster**: Rust candle-BGE embeddings + a Rust vector backend; `ragContext.ts`
  (`fetchRagContext` / `buildFusedContext`) fuses retrieved context into the prompt.
- `askInbox.ts` is the flagship RAG user flow (answer questions about your email).

### 4.3 Why RAG is a scenario, not a module

It reuses the **cloud or local embedding path** (Scenario A/C) and a vector index
(declared as `rag_index_meta` table in `ai_suite`). No separate install, no separate
feature flag beyond `enable_ai` + `rag_enabled`.

---

## 5. Unified Router — "one thing handling different scenarios"

The router's job: given a request, pick the scenario + backend, then fall back.

```
request
  └─ is it a completion/chat?  ──► try local LLM (Ollama/LM Studio/Custom) if preferLocal
  │                                 └─ else cloud (gateway_chat)
  └─ is it vision/detection?  ──► BackendRegistry.select_or_fallback(preference)
  │                                 auto → highest-priority available (Candle GPU > ONNX DirectML > …)
  └─ is it a RAG query?       ──► embed (provider or Rust BGE) → vector retrieve → cloud/local LLM answer
```

**Selection inputs** (all within `ai_suite` config/flags):
- `enable_ai` — master gate (everything off without it)
- `enable_ai_cloud` — allow/deny remote providers (false = air-gapped)
- `ai_local_enabled` / `inference_backend` — local scenario on/off + engine
- `enable_ai_local_first` — prefer local before cloud
- `rag_enabled` — retrieval path on/off

There is **no code path that says "this call goes to the cloud-AI module vs the
local-AI module"** — there is one module and one router deciding per call. That is the
design you wanted.

---

## 6. Security & Privacy

- **API keys** stored via the `security` module; redacted from all error messages.
- **Local inference = private by default**: YOLO/content-guard/bg-removal never touch
  the network. `classify_content` reports `model_unavailable` honestly rather than
  passing unsafe content.
- **Air-gapped mode**: `enable_ai_cloud=false` + `ai_local_enabled=true` → only local
  backends answer; cloud is unreachable.
- **Feature-flag gating** is enforced at the command boundary (`require_feature`), so
  a disabled scenario simply short-circuits (e.g. `ai_local_infer_yolo` returns `[]`
  when `local_ai_enabled` is false).
- **RAG leakage**: provider-embedding RAG sends text to the embedding endpoint;
  Rust-BGE RAG keeps text on-device. The embedding `source` field is surfaced so the
  UI can show where data went.

---

## 7. Per-project wiring

### Simple-Signage (`Simple-Signage/`)
- Cloud: `src/core/ai/*` + `src-tauri/src/ai` + `src-tauri/src/ai_gateway`.
- Local: `src-tauri/src/ai_local/*` (registry/onnx/candle), `src/core/ai/useLocalAiEngine.ts`,
  `src/core/media/toolbelt/localAi.ts`.
- RAG: LanceDB vector store (per `module-manifests/ai.json`).
- Feature doc: `docs/04-FEATURES/09-ai.md` (rewritten to this unified model).
- Spec: `docs/specs/AI_SIDECAR.md`.

### smeMaster (`smeMaster/`)
- Cloud + RAG: `src/shared/services/ai/*` (providerManager, embeddingService,
  ragContext, askInbox, categorizationManager, taskExtraction, writingStyleService,
  workflowGenerator, …).
- Providers: same 8 (`types.ts`), **plus OpenRouter** (aggregator).
- UI: `src/shared/components/ai/AiGenerationFlow.tsx`.
- Manifest: `module-manifests/ai.json` (points to this catalog).

### masterBuilder (shared core)
- `catalog/ai_suite.json` — the consolidated manifest (supersedes the thin `ai.json`).
- `module-manifests/ai.json` — kept for backward-compat registry entry; cross-links
  to `ai_suite.json`.
- Module system already supports "one manifest → one module with many scenarios"
  (config_fields, capabilities, event pub/sub). `ai_suite` is the canonical example.

---

## 8. Roadmap / open scenarios

- [ ] **Sidecar** deployment of local backends (isolation + smaller binary) — `AI_SIDECAR.md`.
- [ ] **llama.cpp / GGUF** backend (larger on-device LLMs) behind `InferenceBackend`.
- [ ] **whisper.cpp** transcription backend (audio → text scenario).
- [ ] **WebGPU** backend for driverless GPU everywhere.
- [ ] **Local-first RAG** default (Rust BGE) so air-gapped RAG needs no provider.
- [ ] **Routing telemetry**: `ai_inference_log` captures mode/model/latency per call.

---

## 9. Related references

- Manifest: `masterBuilder/catalog/ai_suite.json`
- Decision note: `masterBuilder/AI-MODULE-DECISION.md`
- Simple-Signage feature doc: `Simple-Signage/docs/04-FEATURES/09-ai.md`
- Sidecar spec: `Simple-Signage/docs/specs/AI_SIDECAR.md`
- Module system: `masterBuilder/README.md` (catalog + marketplace + RBAC)
- Feature flags: `Simple-Signage/docs/04-FEATURES/18-feature-flags.md`
