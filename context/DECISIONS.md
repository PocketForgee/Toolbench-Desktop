# Decisions

Locked decisions, newest first. Change one only when the user says so, and add a new line instead of rewriting the old one.

| Date | Decision | Detail in |
|---|---|---|
| 2026-12-11 | Progress lives in `context/`; ticks only through `tools/progress.mjs`; project knowledge graph with graphify | `context/README.md` |
| 2026-12-11 | Build in 10 phases, Android first; Windows after. One phase at a time, each ends at a user-approved gate | `build-plan/README.md` |
| 2026-12-11 | Definition of Done per tool: ≥3 examples (normal, edge, invalid), reference cross-check, 200-input fuzz, all UI states, a11y, perf, offline, Send to | `build-plan/00-RULES.md` |
| 2026-12-11 | UI/UX locked: "Sketchbook" (jellykit layout and Inter, AtmosSketch paper, ink and pastels). Light mode is the default; options Light, Dark, System | `DESIGN.md` |
| 2026-12-11 | Stack locked: Tauri 2, React 19 + TS strict + Vite + Tailwind v4, Rust engine crate, SQLite via rusqlite | `build-plan/00-RULES.md` |
| 2026-12-11 | Android: minSdk 26, targetSdk 35, arm64-v8a + x86_64, NDK r27+, JDK 21, 16 KB pages, no INTERNET permission by default | `build-plan/00-RULES.md` |
| 2026-12-11 | FFmpeg 7 LGPL-only, shared, minimal build; no x264/x265, no rubberband; H.264 via MediaCodec / Media Foundation | `build-plan/PHASE-08.md` |
| 2026-12-11 | Budgets: Android download ≤ 32 MB; startup JS ≤ 200 KB gzip; tool chunk ≤ 150 KB gzip; cold start < 1 s Android, < 400 ms Windows | `build-plan/00-RULES.md` |
| 2026-12-11 | 1,000 tools in v1: 551 jellykit parity + 449 new; 991 on Android, 9 Windows-only | `prototypes/shared/catalog.json` |
| 2026-12-11 | No AI tools. Audience global, India included; regional tools carry `region` | plan |
| 2026-12-11 | Our own name, look and copy; jellykit is a coverage checklist only | plan |
| 2026-12-12 | Toolchain on `D:\dev` (Rust, JDK 21, MSVC Build Tools, Gradle cache, pnpm store, AVD, emulator image); Android SDK stays on C: | user ("install on the D drive") |
| 2026-12-12 | targetSdk **36**, not 35: Play requires API 36 for new apps from 31 Aug 2026. compileSdk 37 (Tauri template) | phase 1, needs user OK |
| 2026-12-12 | Release manifest strips INTERNET and ACCESS_NETWORK_STATE; debug keeps INTERNET for `tauri android dev` | phase 1 |
| 2026-12-12 | Android plugin hand-written (`tauri plugin new` needs a TTY); crate `tauri-plugin-toolkit` in `android-plugin/`, Kotlin package `com.ultimatetoolkit.toolkit` | phase 1 |
| 2026-12-12 | React Compiler through Babel (`@rolldown/plugin-babel` + `reactCompilerPreset`); the native oxc compiler is still experimental | phase 1 |
| 2026-12-12 | Tailwind palette switched off (`--color-*: initial`): utilities exist only for DESIGN.md tokens | phase 1 |
| 2026-12-12 | Emulator: API 35 Google APIs **16 KB page** x86_64 image (`D:\dev\sysimg`, started with `-sysdir`); the SDK's API 35 and 37.1 images were incomplete | phase 1 |
| 2026-12-12 | Router: TanStack Router with **hash history**, so Android back walks the web view history. Sheets and confirms are native `<dialog>` | phase 2 |
| 2026-12-12 | Files on Android stay SAF `content://` URIs; Kotlin detaches an fd and Rust owns it (`File::from_raw_fd`). Rust reads paths only inside the app cache (widen for Windows in phase 9) | phase 2 |
| 2026-12-12 | Outputs live in the app cache until saved and are cleared at start-up. Save = MediaStore Downloads (Android 10+), "Save as" on Android 8–9. No storage permission | phase 2 |
| 2026-12-12 | Photo metadata: EXIF orientation is applied to pixels and **all** metadata is dropped on re-encode (plan said strip GPS only). No `kamadak-exif`: `image` 0.25 reads orientation | phase 2 |
| 2026-12-12 | mozjpeg built without nasm: NEON SIMD on arm64, plain C on x86_64. libdeflate (via oxipng) needs `/std:c11` on MSVC, set in `.cargo/config.toml` | phase 2 |
| 2026-12-12 | File tools' examples name the `cargo test` cases that prove them; the JS example runner skips `file` and `studio` templates | phase 2 |
| 2026-12-12 | APK growth to 10.29 MB in phase 2 (image engine, ZIP, SQLite) approved by the user | phase 2 |
| 2026-12-12 | Release builds get the INTERNET permission for 4 online tools only: DNS Lookup (DoH), Password Breach Check (k-anonymity), HTTP Client, WebSocket Client. They call the network only when the user taps; every other tool stays offline | user ("yes we can do that") |
| 2026-12-12 | Offline word data is English only and common-words sized: SCOWL 10–60 (79k words) for spelling and anagrams, CMU dictionary for rhymes. Bigger or other-language dictionaries stay optional downloads for later | phase 3 |
| 2026-12-12 | Password strength uses zxcvbn core + language-common with our own word list; the 880 KB English name and Wikipedia lists are not bundled, and the English feedback text is written into the tool | phase 3 |
| standing | The user uploads to the Play Store; Claude never publishes alone. Commits carry no Claude attribution | `build-plan/00-RULES.md` |

## 2026-12-12 · PGP in TypeScript, not rpgp
rpgp (the Rust `pgp` crate) brings many cipher and curve crates into the Android binary, likely well over the 1 MB growth limit. A small OpenPGP on the audited noble libraries covers what people actually exchange (GnuPG's default Ed25519/Curve25519 keys, RSA keys, password messages, GnuPG 2.4's OCB messages) in a 20.6 KB gzip chunk that loads only with the two PGP tools. Revisit if signing or RFC 9580 v6 keys are asked for.

## 2026-12-13: PDF stack, AVIF, phase 5 size (user)
- PDF: **PDFium (pdfium-render, prebuilt pdfium-binaries) + lopdf**, as the plan says. It costs about +6.5 MB; the user approved it past the 1 MB rule.
- AVIF: **ravif** approved (+1.08 MB measured) for Image to AVIF.
- Phase 5 growth of +1.44 MB (15.1 → 16.6 MB) is accepted as is.

## 2026-12-13: no qpdf
lopdf 0.48 encrypts with AES-256 (R6) and decrypts RC4 and AES, so qpdf's main job is covered without an NDK CMake build or more APK size. Repair goes through PDFium's re-save plus lopdf's xref rebuild. Revisit only if a real file defeats both.

## 2026-12-14: download limit 45 MB, Wi-Fi Transfer approved
- The user raised the Android download limit from 32 MB to **45 MB**, to fit the LGPL FFmpeg that Phase 8 needs. Phase 7's +3.47 MB growth (to 31.36 MB) is accepted.
- The user approved building Wi-Fi File Transfer. It opens a LAN socket only while its screen is open.

## 2026-12-14: Phase 8 live audio without Kotlin
The plan put the tuner's YIN in Rust behind a Kotlin mic plugin. Instead the WebView's getUserMedia and WebAudio feed YIN in TypeScript (`src/studios/audio/pitch.ts`), about 20 frames a second. Tauri's WebChromeClient already requests RECORD_AUDIO at that moment, and there's no per-frame IPC. Only the screen recorder needs Kotlin (MediaProjection has no web API on Android).

## 2026-12-15: app name locked: Toolbench
- **Play title:** `Toolbench: All-in-One Tools` (27 characters). **Launcher label:** `Toolbench`.
- **Why this name:**
  - Play (US) had no app called Toolbench.
  - "all in one tools" is the search where the rivals are small apps (45 to 280 tools) that all use that exact phrase in their titles.
- **Rejected:**
  - Kitbag: a sports retailer's trademark.
  - Pocket Workshop: taken ("Metrava: Pocket Workshop").
  - Tool Kit: crowded.
  - "1000 tools" in the title: false on Android, where there are 991.
- **Not yet applied** to the app itself (productName, the Android label, the window title). The package id `com.ultimatetoolkit.app` stays: it is invisible and can't change after the first upload.
- A formal trademark search is still the user's to do.

## 2026-12-16: banner ads, laid out below the page
The app will carry banner ads on every screen. The web side is ready; the native AdMob part is not built yet.
- **Where:** the banner sits at the very bottom, over the gesture bar. The Android shell shrinks the WebView to make room for it, so the banner is never laid over the page. No sheet, toast, lightbox or bar can cover it, and nothing breaks when an ad fails to load.
- **Contract with `MainActivity.kt`** (`src/core/store.ts`):
  - `ToolkitShell.insets()` returns `"top,bottom,ad"`. `ad` is the banner's height in CSS px, or 0 when none is loaded. While a banner shows, `bottom` is 0, because the banner covers the gesture bar.
  - `ToolkitShell.adVisible(on)` is optional. `useNoAd` calls it to hide the banner in full-screen modes: Present, Screen test, Touch test and the running Teleprompter.
- **Space:** while a banner shows (`html.ads`), the app bar shrinks from 64 to 56 px and the bottom navigation from 72 to 60 px. Page end padding and the action bar also tighten. This gives back about 50 px of the banner's height.
- **Preview:** open the web build with `?ads` before the `#` to see a 50 px slot in place.
- **Built (same day, user's AdMob app `ca-app-pub-5251240098192139~7193767061`, unit `…/9628358717`):**
  - `play-services-ads` **24.9.0** and UMP 3.2.0. 25.x is built with Kotlin 2.4, and moving the Tauri toolchain to Kotlin 2.4 produced an APK that crashed at launch (cause not seen: no phone log), so the toolchain stays on Kotlin 2.2.10. `MainActivity` puts a fixed **320×50** banner in a strip under the WebView and shortens the WebView by the strip's height. The strip has 4 dp of paper and a hairline above the ad, against stray taps. The adaptive and large adaptive sizes were rejected: they can reach 90 to 150 dp.
  - The strip shows only once an ad has loaded, so offline or with no fill it takes no room. It hides while the keyboard is up and during full-screen modes. `html.ads` stays on while it is hidden, so the bars don't jump.
  - Consent: UMP runs at every launch. The ads SDK starts only when `canRequestAds()` is true and the app's own WebView is in place, so it never races the app's start. Every ads and consent call is wrapped (`runCatching`): an ads failure costs the banner, never the app. Settings shows "Privacy choices" when UMP says an entry point is required.
  - Ads are capped at PG content, because the app is rated Everyone.
  - Debug builds and builds made with `-PtestAds` (or `ORG_GRADLE_PROJECT_testAds=true`) use Google's test banner unit. Plain release builds, as uploaded to Play, use the real unit.
  - The release manifest no longer removes ACCESS_NETWORK_STATE, which the ads SDK needs. The SDK also adds AD_ID.
- **The user's to do:** a GDPR message in AdMob (Privacy & messaging), app-ads.txt on the developer website, Play's "Contains ads" and Advertising ID declarations, and the Data safety form (context/store-listing.md).
