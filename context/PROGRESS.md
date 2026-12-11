# Progress

Last updated: 2026-12-12

## Now

**Phase 2 is built and waiting for the user's tests.** APK: `out/ToolKit-0.1.0-phase2-arm64-release-testsigned.apk` (10.35 MB, debug-key signed). 7 pilot tools done. APK grew 4.5 MB (image + ZIP engine, SQLite): needs the user's OK under the 1 MB rule.

## Phases

| # | Phase | Status | Gate |
|---|---|---|---|
| 0 | Planning, catalog, prototypes, design lock | Done | Approved 2026-12-11 |
| 1 | Foundation | Done 2026-12-12 | APK 5.80 MB, no INTERNET; user confirmed it runs. Cold start not measured |
| 2 | Shell, platform and pilots | Built 2026-12-12, user testing | APK 10.29 MB unsigned, no INTERNET, 16 KB aligned. Growth +4.5 MB needs user OK |
| 3 | Text, developer, security, design code | Not started | |
| 4 | Calculators, converters, everyday numbers | Not started | |
| 5 | Images | Not started | |
| 6 | PDF and documents | Not started | qpdf on NDK: ask the user if the spike takes more than a day |
| 7 | Data and files | Not started | Wi-Fi transfer needs the user's OK |
| 8 | Media | Not started | FFmpeg size and licence report: user review |
| 9 | Studios, trackers, device | Not started | |
| 10 | Hardening and Play release | Not started | Network permission decision; the user uploads to Play |

## Tool counts

<!-- counts:start -->
Android: 7 of 991 built. All: 7 of 1000.

| Phase | Built | Total | Left |
|---|---|---|---|
| 2. Shell, platform and pilot tools | 7 | 7 | 0 |
| 3. Text, developer, security, social text and design code tools | 0 | 282 | 282 |
| 4. Calculators, converters and everyday numbers | 0 | 270 | 270 |
| 5. Images (Rust image engine) | 0 | 131 | 131 |
| 6. PDF and documents | 0 | 97 | 97 |
| 7. Data and files | 0 | 79 | 79 |
| 8. Media (FFmpeg) | 0 | 65 | 65 |
| 9. Studios, trackers and device tools | 0 | 60 | 60 |
| Desktop later | 0 | 9 | 9 |
| **All** | **7** | **1000** | **993** |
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

No app code exists yet. The Tauri project is created in phase 1.

## Open questions for the user

None right now. Gate questions come up at the end of phases 6, 7, 8 and 10.

## Next step

The user installs the APK and reports: it opens, the token page shows engine version and "android …", fonts look right with the network off, cold start (`adb shell am start -W -n com.ultimatetoolkit.app/.MainActivity`). The user also confirms targetSdk 36. Then the user says "start phase 2".
