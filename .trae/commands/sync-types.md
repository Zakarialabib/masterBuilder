---
description: Verify React ↔ Rust type consistency across the IPC boundary
---

## Type Sync Check

Verify that TypeScript IPC wrappers in the frontend match Rust command signatures in the backend.

### Steps

1. **Read `src/bindings/internal.ts`** — extract all typed IPC wrapper definitions (camelCase request/response DTOs, e.g. `ipc.modulesList()`).
2. **Read `src-tauri/src/ipc/mod.rs`** — find all registered `#[tauri::command]` functions and their parameter/return types.
3. **Cross-reference**:
   - For each Tauri command in Rust (`modules_list`), check that its TS wrapper (`ipc.modulesList()`) matches (name, params, return).
   - For each IPC event emitted via the EventBus (`src-tauri/src/automation/`), check that its payload type matches the frontend `listen()` / event-bus handler.
   - Check serde renames: Rust `snake_case` columns vs frontend `camelCase` DTOs.
4. **Report mismatches**:
   ```json
   {
     "command": "modules_list",
     "rust_signature": "fn modules_list() -> Result<Vec<ModuleInfo>, String>",
     "ts_signature": "modulesList: () => ModuleInfo[]",
     "match": true/false,
     "issue": "description if mismatch"
   }
   ```
5. **Report type drift** — any commands/wrappers on one side that don't exist on the other.

Do NOT make changes. This is a diagnostic command.
