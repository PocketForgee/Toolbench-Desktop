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

## 2026-12-23: Windows app
The user asked for the full desktop build from the shared code, following DESIGN.md and the "After phase 10" plan.
- **One code base.** Tools, templates, studios and the Rust engine are the same files on both platforms. The Windows equivalents of the Android parts sit in `android-plugin/src/desktop.rs` (files, saving, HTTP, HEIC, speech, device facts) and answer the same command names as the Kotlin plugin.
- **The shell is its own chunk.** `src/shell/desktop.tsx` and `src/ui/desktop.css` load only on Windows. Shared screens carry a few wrapper elements (`.toolpage`, `.ws-side`, `.ws-lead`) that draw nothing on the phone.
- **Files.** A picked, dropped or opened file is granted by the Rust side and opened read-only. The page never sends a path that wasn't granted. Saving never overwrites: a taken name becomes "name (1).ext".
- **File associations.** The installer adds Toolbench to "Open with" and to Default apps. It never takes over a file type, so the user's present defaults stay.
- **Opened files.** A file dropped on an open tool goes to that tool. A file opened from Explorer always shows the "Open with" list.
- **Global hotkey.** Ctrl+Alt+T opens the search. It can be changed or turned off in Settings.
- **Tray.** Always there. Closing the window quits, unless "Keep running when closed" is on (off by default).
- **Updates.** Checked only when the user clicks the button in Settings. The update address and the signing key are the user's to supply, and the button is off until they are set in `src-tauri/tauri.windows.conf.json`.
- **H.264 on Windows** goes through Media Foundation (`h264_mf`), with MPEG-4 when the PC has no H.264 encoder.
- **Wording.** `src/core/pcwords.ts` turns "this phone" and "Tap" into "this PC" and "Click" while the Windows bundle is built. The tool files keep the phone's text.

## 2026-12-23: Windows window and layout

The user asked for a title bar like their Event Faces app, a sidebar that can be switched, no empty space on the right, and a layout for any display. `DESIGN.md` §4.1 has the values and replaces the 1360 maximum width.
- **Title bar.** Drawn by the page. A see-through native window over the three buttons (`src-tauri/src/titlebar.rs`) tells Windows which is which, because the snap layouts only appear over a real maximise button. It also keeps the buttons working while a dialog is open. Sticky notes keep Windows' own title bar.
- **Sidebar.** Names or icons only, kept in the window's local storage so it is right from the first frame.
- **Room on the right.** Workspaces grow up to a readable width. What is left shows other tools of the group, Pinned and Recent, instead of stretched fields.
- **Smallest window.** 480 × 420 instead of 480 × 560: at 200% scaling a 1080p screen is only 540 tall, and the bottom of the app would have been out of reach.

## 2026-12-23: Right-click menu

The user asked for every tool that suits a file in Explorer's right-click menu, one click from the result, with a checkbox in the installer that is ticked at first.
- **How it's shown.** A small DLL (`crates/explorer-menu`) that Explorer loads, registered for the current user. Plain registry entries start one copy of the app per file and can't hide by file type; the DLL gets the whole selection at once. It only draws the menu and starts Toolbench. It must never panic, because it runs inside Explorer.
- **Where the menu comes from.** `src/core/explorer.ts` sorts the ToolDefs, and `tests/explorer.test.ts` writes `crates/explorer-menu/menu.tsv` from it. A new file tool appears by itself. A new studio or text tool fails the snapshot until someone decides which files it suits.
- **Three flows.** `run`: at once with the defaults. `ask`: a few settings first (passwords, pages, sizes, formats, times, and file order for merging). `app`: viewers, editors, studios and online tools open in Toolbench with the file loaded.
- **Saving.** Next to the original, never over a file. Many files from one go into a folder named after it. If Windows refuses the folder, the user picks another. Text reports are shown, with Copy and Save.
- **Installer.** The checkbox is on its own page before installing. The answer is kept in `HKCU\Software\Toolbench` and used by updates. Uninstalling removes the entry.
- **Windows 11's first menu** takes only entries from a signed app package. That needs a code-signing certificate Windows trusts, whose subject name goes in the package's manifest. The DLL already speaks the interface such a package uses (`IExplorerCommand`). Until then the entry is under "Show more options" (Shift+F10).

## 2026-12-23: Windows builds

`pnpm build:windows` builds the installer into `out/`. The settings are in `tools/build-windows.mjs`, not `Cargo.toml`, so the Android build is unchanged.
- **Thin LTO, 16 units.** The old one-core "fat" link-time optimisation took 350 of the 480 seconds.
- **At the same time:** type check, pages and the menu DLL.
- **No gzip sizes** in the Windows page build.
- **Jobs follow free memory**, about 0.8 GB each, because a build was once stopped by low memory.
- **No GPU.** Rust, Vite and NSIS have no step that can run on one.

## 2026-12-23: Windows app, second round

The user asked to take the whole desktop app as far as it can go. Nothing in the stack, the design tokens or the tool list changed.
- **Video encoding.** The graphics card's H.264 encoder is tried first, then Windows' own, then MPEG-4. Windows' own ignores the requested size (asked for 3.75 MB, it made 10 to 11 MB), so Compress Video to Target Size encodes again, smaller, up to three tries, and says so if the file is still too big.
- **Files side by side.** Up to 2 to 16 files at once, by the PC's memory (one per 2 GB). The phone keeps 4. Sound-only jobs run up to 6 at once; video runs one at a time, because one encode already fills the graphics card.
- **Where Save puts files.** A setting: Downloads (as before), next to the original, or a folder. If the chosen place refuses the file, Downloads is used. The message names the real folder.
- **Folder menu.** Plain registry verbs, not the DLL: six fixed entries need no code inside Explorer. The installer's existing checkbox covers both.
- **"Open with"** uses the same list as Explorer's menu (`menu.tsv`), so it knows every tool, not only the ones picked by hand. The phone keeps its own sheet.
- **Taskbar.** The button shows the progress of the work.
- **Page size** is the web view's own zoom, kept in local storage. F5 and Ctrl R do nothing, because a reload would lose the open file.
- **Nothing made is lost silently.** `src/core/unsaved.ts` knows what is running, waiting to be saved or edited. Leaving a screen asks only for edits, because a finished file result stays on its tool until it is saved. Closing the window and Quit in the tray ask for all three. Text tools ask only before a file replaces typed text. Windows only.
- **FFmpeg ends with the app**, through a Windows job object that holds FFmpeg alone, so an update's installer isn't ended with it.

## 2026-12-23: Windows look and motion

The user asked for the desktop app to be as beautiful as possible, with better components, transitions and animation, inside the locked sketchbook identity. No token changed.
- **One stylesheet for the components.** `src/ui/pc.css` styles them for the main window and the small right-click window, under `html.pc`. `desktop.css` and `quick.css` only lay things out. Before, the small window had the phone's sizes and its dropdowns had no menu style.
- **No animation library.** CSS does nearly all of it. `src/ui/motion.ts` has the three things CSS can't: holding contents while a dialog fades, sliding the card behind a choice, and moving rows. They use the web view's own animation calls and stop when Windows' animation effects are off.
- **Dialogs leave with CSS** (`@starting-style`, `allow-discrete`). The dialog is closed at once for the keyboard and the mouse; only the picture fades.
- **What repeats is short or doesn't repeat.** Home's entrance plays once per start. A quick page never shows its loading blocks.
- **The line-drawing tick** animates `stroke-dashoffset`, which DESIGN.md §9 didn't list. It is now named there as the one exception.
- **Group headers** use the icon on its pastel, as Browse has since 2026-12-14, instead of the dot. The sidebar keeps the dots.
- **Phone.** Every branch is behind `PC` in `motion.ts`, which is `false` in the phone's build, so the code is dropped from it.

## 2026-12-23: Windows redesign and icon set

The user found the look-and-motion round still empty and list-like. Research is in `DESKTOP-RESEARCH.md`; the rules are in `DESIGN.md` 4.1, 6.1 and 7.2.

- **Pages have a maximum width.** This reverses "fills the window". On a 2560 screen the old pages stretched controls and left holes between them.
- **The column of other tools is gone.** One "Related" line at the bottom of the page replaces it, so the tool is the heaviest thing on its page.
- **A start screen instead of an empty drop area**: a drawing of what the tool does, its options or abilities, and files opened before.
- **Windows remembers files that were opened** (path, name, size), in `recent-files.json` in the app's data folder on this PC. It is not sent anywhere, files that are gone are left out, and Settings, "Clear recent" empties it.
- **A separate icon set for Windows.** Tool icons are composed from a subject and an action, so 1,003 tools stay distinct without 1,003 drawings. Icons on pastel tiles are allowed on Windows; `DESIGN.md` 6 still forbids them on Android.
- **Colour tokens are unchanged.**
- **Phone.** Wrappers added to shared studios are plain `div`s or `.ws-side` (`display: contents`). Two texts changed on the phone too: "No entrys yet" is now "No entries yet".
- **Not changed on Android:** QR Code Generator shows no picture of the code there, because the tool defines no preview. Windows now draws it.

## 2026-12-23: No licences row in Windows Settings

The user asked for the row to go. FFmpeg and LAME are LGPL and need their notice to ship with the app, so the build writes the list and the LGPL text to `THIRD-PARTY-NOTICES.txt` in the install folder. Android keeps the row.

## 2026-12-23: "Buy me a coffee" on Windows

The user asked for it. A button at the right of the top bar opens https://buymeacoffee.com/pocketforgee in the browser; the app itself makes no request. Nothing is given in return, which Microsoft Store policy 10.8.2 needs for outside donations. Windows only, because Google Play has its own payment rules. "Works offline" left the top bar; "Needs internet" still shows on online tools.

## 2026-12-29: The desktop app has its own repository

The user asked to split the desktop and mobile apps. This repository (`Toolbench-Desktop`) is the Windows app; `ToolBench` stays the Android app, on its `main` branch.
- **The history came along**, so every earlier version of the Windows app can still be opened and built. Commits before the split also hold the Android files.
- **Left out:** the Android project, the Kotlin plugin, the Play Store and YouTube files, the privacy and ads site, the Android prototype, the phone test and size scripts, the Android FFmpeg script and CI job.
- **`android-plugin/` is now `native-plugin/`.** The crate name (`tauri-plugin-toolkit`) and its commands are unchanged.
- **The phone branches in `src/` and `crates/engine/` stay**, and so do the seven phone-only tools, which the Windows app doesn't list. Tools and templates are the same files as in the mobile app, so a fix can be copied across as it is. `src/` still tells the platforms apart with `__PC__`.
- **Nothing users see changed:** same app identifier, data folder, version and installer.
