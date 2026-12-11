# Phase 1 · Foundation

**Goal:** a signed debug app that opens on the emulator and on a real arm64 phone. It shows the locked design tokens and fonts, and it calls one Rust engine function. CI enforces the budgets from day one. No tools yet.

**Tools:** 0 · **Depends on:** nothing · **Size:** 1–2 sessions

## Prompt

```
Start phase 1 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md and build-plan/PHASE-01.md in full. Do the steps in order. Check each tool version you install and record it in context/LOG.md. Stop and show me the gate report at the end.
```

## Steps

1. **Check the machine.** Report the versions of: `rustup`, `cargo`, `node`, `pnpm`, `java -version` (must be 21), Android SDK platforms, NDK (r27+), `adb devices`.
   - Install what is missing: `rustup target add aarch64-linux-android x86_64-linux-android`, and `sdkmanager "ndk;27.x" "platforms;android-35" "build-tools;35.0.0"`.
   - Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME`.
2. **Create the repo.** Run `git init` (the user's identity; no AI attribution ever). Add `.gitignore`: node_modules, target, gen/android/build, `*.jks`, `keystore.properties`, `.env*`.
3. **Scaffold.**
   - `pnpm create tauri-app`: React + TypeScript + Vite, pnpm, identifier `com.ultimatetoolkit.app`, product name "Tool Kit".
   - Then `pnpm tauri android init`.
   - Turn on TS strict mode, the React Compiler, and Tailwind v4 via `@tailwindcss/vite`.
4. **Workspace.**
   - Make the root `Cargo.toml` a workspace with `src-tauri` and `crates/engine`.
   - `crates/engine` starts with one function, `engine::version() -> String`, and one test.
   - Add a Tauri command `engine_version` and call it from the UI.
5. **Release profile.** Set it as in the plan: `lto="fat"`, `codegen-units=1`, `strip=true`, `panic="abort"`, `opt-level="s"`, with per-package `opt-level=3` overrides prepared for the image/pdf/crypto modules.
   - For Android targets, add `-C link-arg=-Wl,-z,max-page-size=16384` (16 KB page alignment, required by Play for Android 15+).
6. **Android project settings** (`src-tauri/gen/android`):
   - `minSdk 26`, `targetSdk 35`.
   - ABI filters `arm64-v8a`, `x86_64`.
   - `useLegacyPackaging=false` (uncompressed, aligned `.so`).
   - R8 on for release.
   - The **INTERNET permission is removed** (`tools:node="remove"`). The 3 online tools are handled in phase 10 through a separate, explicit decision with the user.
7. **Design foundation.**
   - `src/design/tokens.css` is a copy of `DESIGN.md` §15.
   - Light theme is the default (`data-theme` on `<html>`).
   - **Bundle Inter (variable) and Caveat as local woff2** in `src/design/fonts/`, never Google Fonts.
   - `src/design/icons.ts` is ported from `ICON` in `prototypes/shared/flow.js`.
   - A token preview page at `/dev/tokens` shows colours, type scale and the `.ink` button press.
8. **Android plugin skeleton.**
   - `pnpm tauri plugin new toolkit --android` → `android-plugin/`, registered in `src-tauri`.
   - One method, `ping()`, that returns the Android version.
9. **Tests and CI.**
   - Set up Vitest, `fast-check`, ESLint and Prettier, `cargo clippy` and `cargo test`.
   - Write `scripts/size-report.mjs`, which prints APK/AAB size per ABI and fails above 32 MB.
   - Write `scripts/e2e-android.mjs`, which:
     - installs the debug APK on the emulator;
     - forwards `webview_devtools_remote` with adb;
     - connects Playwright via `connectOverCDP`;
     - checks that the token page renders and `engine_version` returns.
   - GitHub Actions workflow file (not run yet; no remote): lint, typecheck, test, clippy, and an Android build with the size report.
10. **Run it.**
    - `pnpm tauri android dev` on the emulator.
    - `pnpm tauri android build --apk --target aarch64`, installed on the real phone with `adb install`.
    - Measure cold start with `adb shell am start -W`.
11. **Add the phase 1 entry to `context/LOG.md`**: versions, decisions, APK size, cold start.

## Deliverables

- An app that installs and opens on both devices, with the token page and engine version visible.
- `context/LOG.md`, the CI workflow, the size report and the E2E script.

## Gate (adds to 00-RULES §7)

- [ ] The release APK for arm64 is ≤ 12 MB at this point. Report the exact size.
- [ ] Cold start is under 700 ms on the real phone.
- [ ] Inter and Caveat render with the network off.
- [ ] No INTERNET permission in the merged manifest (`aapt dump permissions`).

## Out of scope

Shell screens and tools (phase 2). Windows packaging (later plan).
