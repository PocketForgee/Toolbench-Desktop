# Progress

Last updated: 2026-12-23

## Now

**Windows app built, awaiting the user's tests.** The Android app is finished (phases 1 to 10, release files in `playstore/`). The Windows app runs the same tools, templates, studios and engine in its own desktop shell. It was redesigned on 2026-12-23, with its own icon set (`DESIGN.md` 4.1, 6.1, 7.2). The installer is in `out/`.

## Phases

| # | Phase | Status | Gate |
|---|---|---|---|
| 0 | Planning, catalog, prototypes, design lock | Done | Approved 2026-12-11 |
| 1 | Foundation | Done 2026-12-12 | APK 5.80 MB, no INTERNET; user confirmed it runs. Cold start not measured |
| 2 | Shell, platform and pilots | Done 2026-12-12 | APK 10.29 MB (+4.5 MB approved by the user), no INTERNET; user confirmed it works |
| 3 | Text, developer, security, design code | Done | APK 13.83 MB signed |
| 4 | Calculators, converters, everyday numbers | Done | |
| 5 | Images | Done | |
| 6 | PDF and documents | Done | |
| 7 | Data and files | Done | |
| 8 | Media | Done | LGPL FFmpeg, shared |
| 9 | Studios, trackers, device | Done | |
| 10 | Hardening and Play release | Built | The signed AAB is in `playstore/`; the user uploads to Play |
| W | Windows app | Built 2026-12-23 | Installer in `out/`; awaiting the user's tests. Updates need the user's address and signing key |

## Tool counts

<!-- counts:start -->
Android: 991 of 991 built. All: 1000 of 1000.

| Phase | Built | Total | Left |
|---|---|---|---|
| 2. Shell, platform and pilot tools | 7 | 7 | 0 |
| 3. Text, developer, security, social text and design code tools | 282 | 282 | 0 |
| 4. Calculators, converters and everyday numbers | 270 | 270 | 0 |
| 5. Images (Rust image engine) | 131 | 131 | 0 |
| 6. PDF and documents | 97 | 97 | 0 |
| 7. Data and files | 79 | 79 | 0 |
| 8. Media (FFmpeg) | 65 | 65 | 0 |
| 9. Studios, trackers and device tools | 60 | 60 | 0 |
| Desktop later | 9 | 9 | 0 |
| **All** | **1000** | **1000** | **0** |
<!-- counts:end -->

## What's made

| Path | What it is |
|---|---|
| `DESIGN.md` | Locked design spec "Sketchbook": tokens, type, components, states, motion, light default |
| `build-plan/` | The build as prompts: `00-RULES.md`, `PHASE-01.md` … `PHASE-10.md`, `tools/phase-NN.json` |
| `context/` | This folder: progress, checklist, log, decisions |
| `prototypes/06-sketchbook/index.html` | Desktop home screen, the locked look (with a phone layout) |
| `prototypes/07-android/app.html` | Android app prototype: home, browse, search, library, settings, Image Compressor, Images to PDF |
| `prototypes/07-android/index.html` | Gallery of 11 Android screens |
| `prototypes/01-…05-*/` | The five earlier directions, superseded by 06/07 |
| `prototypes/shared/catalog.json` | All 1,000 tools: id, name, category, template, keywords, platforms, flags |
| `prototypes/shared/engine.js`, `flow.js` | Prototype engine (canvas compression, pdf-lib) and shared flow and icons |
| `tools/build-catalog.mjs` | Builds `catalog.json` |
| `tools/plan-phases.mjs` | Splits the catalog into phases (`build-plan/tools/*.json`) |
| `tools/progress.mjs` | Ticks tools, renders `context/TOOLS.md` and the counts above |
| `tools/flow-test.mjs` | Playwright test of the prototype flow |
| `docs/TOOLS-new.md` | The 449 tools beyond jellykit parity |
| `graphify-out/` | Knowledge graph of the project |
| `src/` | The app's screens, templates, studios and tools, shared by Android and Windows |
| `src/shell/desktop.tsx`, `src/ui/desktop.css` | The Windows shell: title bar, sidebar (names or icons), top bar, Ctrl K, drop and paste anywhere, shortcuts, the tools beside a tool |
| `src/ui/pc.css`, `src/ui/motion.ts` | How components look and move in both Windows windows (`DESIGN.md` §7.1 and §9) |
| `src/shell/desktopSheets.tsx`, `src/shell/FindTool.tsx`, `src-tauri/src/window.rs` | Windows: "Open with", the shortcuts list, the folder tools; window place, taskbar progress, page size, paste |
| `crates/engine/` | The Rust engine, shared |
| `src/shell/Quick.tsx`, `src/core/explorer.ts`, `src-tauri/src/quick.rs`, `crates/explorer-menu/` | Toolbench in Explorer's right-click menu: the small window, the rules for each tool, saving beside the original, the DLL Explorer loads |
| `tools/build-windows.mjs` | The Windows installer: `pnpm build:windows` |
| `desktop-assets/` | Microsoft Store images, package icons and the Partner Center text |
| `android-plugin/` | Device access: Kotlin on Android, `src/desktop.rs` on Windows, the same command names |
| `src-tauri/` | The Tauri app; `src/shell.rs` has the tray, hotkey, updater and opened files |
| `third_party/ffmpeg/` | FFmpeg build scripts for both platforms |

## Open questions for the user

- **Windows updates:** where the update files will be hosted, and a signing key made with `pnpm tauri signer generate`. The address and public key go in `src-tauri/tauri.windows.conf.json`.
- **Windows code signing:** without a certificate, SmartScreen warns on the first run of the installer, and Windows 11 keeps Toolbench under "Show more options" in the right-click menu (`DECISIONS.md`, "Right-click menu").
- **BPM Detector on Android:** the shipped FFmpeg has no raw PCM output (`s16le` in `build-android.sh` should be `pcm_s16le`), so it can't read a tempo. Fixing it means a new Android build.

## Next step

The user installs the Windows app and works through the test list in the last `LOG.md` entry.
