# Log

One entry per working session, newest at the bottom: what was built, what was decided, what deviated from the plan, what was measured, known issues.

## 2026-12-11 · Phase 0: planning

- **Built:** tool catalog (1,000), five UI directions (01–05), the locked Sketchbook home (06) and Android prototype (07), `DESIGN.md`, `build-plan/` (rules, 10 phase prompts, per-phase tool lists), `context/` with `tools/progress.mjs`, graphify knowledge graph.
- **Decided:** see `DECISIONS.md` (stack, design lock, light default, Android first, 10 phases).
- **Measured:** prototypes render with no overflow or console errors at 1440×900 and 412×915. Light theme contrast: ink 12.9, ink2 6.8, ink3 4.8, accent 4.7 on paper.
- **Not done:** taste-skill `lint.mjs` / `inspect.mjs` gates on 06 and 07; no test on a real phone.
- **Next:** phase 1 on the user's go.

## 2026-12-12 · Phase 1 prep: toolchain on D:

- **Installed to `D:\dev`:** VS 2022 C++ Build Tools (MSVC 14.44.35207) in `BuildTools`, Rust 1.100.1 stable (`rustup`, `cargo`, clippy, rustfmt) with targets `aarch64-linux-android` and `x86_64-linux-android`, Temurin JDK 21.0.13.1 in `jdk-21`. Checksums verified (rustup SHA-256, Adoptium SHA-256, Microsoft signature).
- **User env vars:** `JAVA_HOME=D:\dev\jdk-21`, `RUSTUP_HOME=D:\dev\rustup`, `CARGO_HOME=D:\dev\cargo` (bin on user PATH), `GRADLE_USER_HOME=D:\dev\gradle`, `NDK_HOME=%LOCALAPPDATA%\Android\Sdk\ndk\27.1.12297006`. pnpm store `D:\dev\pnpm-store`.
- **Kept on C:** existing Android SDK (`ANDROID_HOME`, NDK 27.1, build-tools 35/36, platforms 34/36), Windows SDK 10.0.26100 (always in Program Files (x86)). Platform 35 not installed: compileSdk 36 targets 35.
- **Checked:** host `cargo run` works; `cargo check --target aarch64-linux-android` passes.
- **Note:** system PATH still has Java 24 first; Gradle and Tauri use `JAVA_HOME`.

## 2026-12-12 · Phase 1: foundation (built, awaiting the user's tests)

- **Built:** Tauri 2.13 + React 19 + TS strict + Vite 8 + Tailwind 4.3 (palette off, tokens only) + React Compiler (Babel preset). Cargo workspace: `src-tauri`, `crates/engine` (`version()` + test), `android-plugin` (`tauri-plugin-toolkit`, Kotlin `ping()`). Token page (light default, theme toggle, engine version, plugin ping, buttons, colours, type, 37 icons). Local woff2: Inter variable (wght+opsz) and Caveat 600, Latin + Latin-ext, OFL. `scripts/size-report.mjs`, `scripts/e2e-android.mjs`, `.github/workflows/ci.yml`.
- **Versions:** rustc/cargo 1.100.1, Node 22.23.4, pnpm 10.26.2, JDK Temurin 21.0.13.1, NDK 27.1.12297006, AGP 9.5.2, Gradle 9.9.2, Kotlin 2.2.10, compileSdk 37.
- **New packages (dev only):** tailwindcss, @tailwindcss/vite, babel-plugin-react-compiler, @rolldown/plugin-babel, @babel/core, vitest, fast-check, eslint + typescript-eslint + react-hooks, prettier, playwright-core, @types/node. Runtime: none added (removed `@tauri-apps/plugin-opener`). Rust: tauri-plugin (build). All MIT/Apache/BSD.
- **Checks green:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (2), `cargo test -p engine` (1), `cargo clippy --workspace --all-targets -D warnings` (host only).
- **APK:** release arm64 **5.80 MB** unsigned / 5.86 MB signed (gate ≤ 12 MB). Merged manifest has **no INTERNET** (`aapt dump permissions`). minSdk 26, targetSdk 36, ABI arm64-v8a only, `.so` 16 KB-aligned (`zipalign -c -P 16`). Signed with the local **debug key** for testing: `out/ToolKit-0.1.0-arm64-release-testsigned.apk`. Web bundle: JS 223 KB, CSS 16 KB, fonts 271 KB (uncompressed).
- **Deviations:** targetSdk 36 (Play rule), plugin hand-written (`tauri plugin new` needs a TTY). See `DECISIONS.md`.
- **Not done (the user tests):** emulator run and `pnpm e2e:android`, real-phone install, cold start, fonts with network off. The user does all testing; Claude runs no emulators.
- **Known:** Gradle warns the JDK is newer than AGP prefers ("Use a lower version of the JDK"); build passes. `D:\dev\vs-cache` (1.2 GB, admin-owned) can be deleted from an admin shell.
