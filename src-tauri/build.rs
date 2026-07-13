//! Build script. We intentionally use hand-maintained TS bindings
//! (src/bindings/internal.ts) rather than tauri-specta codegen, so the IPC
//! contract is fully under our control and the skeleton compiles without a
//! codegen step. See docs/DEVELOPER-GUIDE.md §IPC.

fn main() {
    tauri_build::build();
}
