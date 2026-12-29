<p align="center">
  <img src="src-tauri/icons/128x128.png" width="96" height="96" alt="Toolbench icon">
</p>

<h1 align="center">Toolbench</h1>

<p align="center">
  1,001 everyday tools in one Android app. They work on the phone itself: 996 run with no internet, and your files are never uploaded.
</p>

<p align="center">
  <a href="https://toolbench-app.vercel.app/privacy">Privacy policy</a>
</p>

<p align="center">
  <img src="play-store/phone-screenshots/01-home.png" width="22%" alt="Home screen with search and pinned tools">
  <img src="play-store/phone-screenshots/03-search.png" width="22%" alt="Searching for a tool">
  <img src="play-store/phone-screenshots/05-pdf.png" width="22%" alt="PDF tools">
  <img src="play-store/phone-screenshots/08-dark.png" width="22%" alt="Dark theme">
</p>

## What's inside

| Group | Tools | Examples |
|---|---:|---|
| Developer | 151 | JSON, YAML, CSV and XML formatters, regex tester, JWT decoder, hashes, cron |
| Images | 132 | compress to a target size, HEIC/AVIF/WebP, crop, resize, passport photos, EXIF |
| PDF | 84 | merge, split, compress, sign, fill forms, page numbers, PDF to images |
| Text & writing | 72 | word counter, case converter, readability, Markdown editor, teleprompter |
| Utilities | 72 | unit converters, scientific calculator, QR codes, date difference, time zones |
| Media | 65 | trim and convert video and audio, video to MP3, GIFs, subtitles, screen recorder |
| Data | 58 | Excel, CSV, Parquet and SQLite viewers, SQL over CSV, pivot tables, charts |
| Finance | 55 | EMI, SIP, FD, Indian income tax (old and new regime), budget tracker |
| Others | 312 | design and print makers, student, math, health, business, security, home, kitchen, travel, device tests |

Other features:

- **Search by intent.** You can type "make pdf smaller" or "jpg to png".
- **Open with and share.** Send a file to Toolbench from another app, and it suggests the tools that take that file.
- **Chains.** One tool's result goes straight into the next, such as resize, then images to PDF, then compress. A chain you use often can be saved.
- **Password Vault.** It's encrypted with Argon2id and AES-256-GCM.

**Online tools.** Only five tools use the internet, and only when you run them: currency rates, DNS lookup, password breach check (it sends just 5 characters of a hash), an HTTP client and a WebSocket client. A banner ad from Google AdMob keeps the app free. The [privacy policy](https://toolbench-app.vercel.app/privacy) says exactly what it collects.

## How it's built

| Layer | What | Where |
|---|---|---|
| Shell | [Tauri 2](https://tauri.app) app for Android (and Windows) | `src-tauri/` |
| Interface | React 19, TypeScript, Vite, Zustand, TanStack Router | `src/` |
| Engine | Rust crate for PDF, images, archives, documents, media jobs | `crates/engine/` |
| Android extras | Kotlin plugin: file picker, share, camera, sensors, screen recorder | `android-plugin/` |
| PDF rendering | [PDFium](https://github.com/bblanchon/pdfium-binaries), pinned and checked by SHA-256 | `tools/fetch-pdfium.mjs` |
| Video and audio | FFmpeg 7.1.1, LGPL-only shared build, run as a child process | `third_party/ffmpeg/` |

Each tool is one file in `src/tools/<group>/`, built on a small set of templates (`src/templates/`). Bigger tools are studios (`src/studios/`). `tools/build-catalog.mjs` generates the catalog from the tool files.

Other folders:

| Folder | Contents |
|---|---|
| `DESIGN.md` | The design spec ("Sketchbook": paper, ink and pastels) |
| `context/` | The project's running record: progress, decisions, session log |
| `build-plan/` | The phase-by-phase build plan |
| `tests/`, `fixtures/` | Vitest suites and the sample files they use |
| `privacy/` | The privacy policy site and `app-ads.txt`, deployed to Vercel |
| `play-store/`, `playstore/` | Store graphics, and the Play Console answers |

## Building

### Requirements

- Node 22+ and pnpm 10
- Rust (stable) with the `aarch64-linux-android` target
- Android SDK with NDK r27 (`27.0.12077973`), and JDK 21

### Steps

```sh
pnpm install
node tools/fetch-pdfium.mjs                 # PDFium into $PDFIUM_HOME (default D:/dev/pdfium)
# FFmpeg: run third_party/ffmpeg/build-android.sh in MSYS2 once; output in $MEDIA_HOME (default D:/dev/media/out/arm64)

pnpm dev                                    # interface in a browser, for quick work
pnpm build:windows                                # Windows installer, into out/
pnpm tauri android build --apk --target aarch64   # release APK
pnpm tauri android build --aab --target aarch64   # Play bundle
```

### Release signing

Release builds are signed when `src-tauri/gen/android/keystore.properties` exists. That file is git-ignored and must never be committed.

```properties
storeFile=D:/path/to/upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Release builds use the live AdMob banner. Add `-PtestAds`, or set `ORG_GRADLE_PROJECT_testAds=true`, to get Google's test banner instead. Use a test build on your own phones.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test                 # Vitest
cargo test -p engine      # Rust engine, including PDF golden tests
pnpm size                 # bundle size report
```

## Open-source parts

On Android, Settings → About → Open-source licences lists every third-party component: Rust crates, npm packages, native libraries and fonts. On Windows the same list is `THIRD-PARTY-NOTICES.txt` in the install folder. `tools/licences.mjs` generates that list and stops with an error if a GPL component appears. FFmpeg and LAME are LGPL and ship as separate shared libraries. Their sources and build script are in `third_party/ffmpeg/`.

## Contact

pocket.forge01@gmail.com
