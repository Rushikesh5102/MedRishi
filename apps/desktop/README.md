# MedRishi Desktop Shell (POS + Migration Agent)

- **Framework:** Tauri v2 (Windows 10/11) wrapping the shared React POS (`apps/web`) and bundling `services/migration-worker` as a Python sidecar.
- **Native Capabilities:**
  - ESC/POS USB thermal receipt printing (POS)
  - Local SQLite offline POS cache
  - Read-only legacy ERP detection & AES-256-GCM encrypted migration staging
- **Build Prerequisites (Windows):** Rust toolchain (`rustup`), Visual Studio C++ Build Tools, and `@tauri-apps/cli`.
