<p align="center">
  <img src="src-tauri/icons/128x128.png" width="96" height="96" alt="Toolbench icon">
</p>

<h1 align="center">Toolbench for Windows</h1>

<p align="center">
  1,003 everyday tools in one Windows app. They work on the PC itself: 998 run with no internet, and your files are never uploaded.
</p>

<p align="center">
  <a href="https://github.com/PocketForgee/ToolBench">Android app</a>
</p>

<p align="center">
  <img src="desktop-assets/screenshots/01-home.png" width="48%" alt="Home with the file drop area and pinned tools">
  <img src="desktop-assets/screenshots/03-pdf.png" width="48%" alt="PDF Studio with the pages of a PDF">
</p>
<p align="center">
  <img src="desktop-assets/screenshots/05-right-click.png" width="48%" alt="Toolbench opened from File Explorer's right-click menu">
  <img src="desktop-assets/screenshots/10-dark.png" width="48%" alt="Dark theme">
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
| Others | 314 | files, design and print makers, student, math, health, business, security, home, kitchen, travel |

Nine tools are only on Windows: clipboard history, sticky notes, screen eyedropper, disk space analyzer, large file finder, empty folder finder, bulk file organizer, photo organizer and folder compare.

Other features:

- **Right-click in File Explorer.** Choose Toolbench on one file or many, pick a tool, and the result is saved beside the original. On Windows 11 it's under "Show more options".
- **Drop any file.** Toolbench shows the tools that work on it.
- **Search by intent.** Press Ctrl K and type "make pdf smaller" or "jpg to png". Ctrl+Alt+T opens the search from anywhere in Windows.
- **Chains.** One tool's result goes straight into the next, such as resize, then images to PDF, then compress. A chain you use often can be saved.
- **Password Vault.** It's encrypted with Argon2id and AES-256-GCM.

**Online tools.** Only five tools use the internet, and only when you run them: currency rates, DNS lookup, password breach check (it sends just 5 characters of a hash), an HTTP client and a WebSocket client. There is no account and there are no ads.

## How it's built

| Layer | What | Where |
|---|---|---|
| Shell | [Tauri 2](https://tauri.app) app for Windows: window, tray, hotkey, updater | `src-tauri/` |
| Interface | React 19, TypeScript, Vite, Zustand, TanStack Router | `src/` |
| Engine | Rust crate for PDF, images, archives, documents, media jobs | `crates/engine/` |
| Windows extras | Rust plugin: file dialogs, saving, HTTP, HEIC, speech, device facts | `native-plugin/` |
| Right-click menu | The DLL that File Explorer loads | `crates/explorer-menu/` |
| PDF rendering | [PDFium](https://github.com/bblanchon/pdfium-binaries), pinned and checked by SHA-256 | `tools/fetch-pdfium.mjs` |
| Video and audio | FFmpeg 7.1.1, LGPL-only shared build, run as a child process | `third_party/ffmpeg/` |

Each tool is one file in `src/tools/<group>/`, built on a small set of templates (`src/templates/`). Bigger tools are studios (`src/studios/`). `tools/build-catalog.mjs` generates the catalog from the tool lists.

The Windows shell is `src/shell/desktop.tsx` with `src/ui/desktop.css`. The tools, templates and engine started as the same code as the [Android app](https://github.com/PocketForgee/ToolBench), so they still hold its small phone branches. `__PC__` in `vite.config.ts` picks the Windows side. A fix to a shared tool has to be made in both repositories.

Other folders:

| Folder | Contents |
|---|---|
| `DESIGN.md` | The design spec ("Sketchbook": paper, ink and pastels) |
| `context/` | The project's running record: progress, decisions, session log |
| `build-plan/` | The phase-by-phase build plan |
| `prototypes/` | The HTML prototypes the design was chosen from |
| `tests/`, `fixtures/` | Vitest suites and the sample files they use |
| `desktop-assets/` | Microsoft Store images, package icons and listing text |

## Building

### Requirements

- Windows 10 or 11, 64-bit
- Node 22+ and pnpm 10
- Rust (stable, `x86_64-pc-windows-msvc`) and the Visual Studio C++ Build Tools

### Steps

```sh
pnpm install
node tools/fetch-pdfium.mjs                 # PDFium into $PDFIUM_HOME (default D:/dev/pdfium)
# FFmpeg: run third_party/ffmpeg/build-windows.sh in MSYS2 once; output in $MEDIA_HOME_WIN (default D:/dev/media/out/win-x64)

pnpm dev                                    # interface in a browser, for quick work
pnpm build:windows                          # Windows installer, into out/
```

### Updates and signing

The "Check for updates" button stays off until `src-tauri/tauri.windows.conf.json` has an update address (`endpoints`) and a public key (`pubkey`). Make the key pair with `pnpm tauri signer generate`. The private key must never be committed.

The installer has no code-signing certificate yet, so SmartScreen warns the first time it runs.

## Going back to an earlier version

Every commit on `main` is a full copy of the app that can be built again.

```sh
git log --oneline                           # find the commit
git switch --detach <commit>                # open that version, then run pnpm install and pnpm build:windows
git switch main                             # return to the newest version
git revert <commit>                         # undo one change and keep the history
```

The history before 29 December 2026 is shared with the Android app, so those commits also hold its files.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test                 # Vitest
cargo test -p engine      # Rust engine, including PDF golden tests
```

## Open-source parts

`THIRD-PARTY-NOTICES.txt` in the install folder lists every third-party component: Rust crates, npm packages, native libraries and fonts. `tools/licences.mjs` generates that list and stops with an error if a GPL component appears. FFmpeg and LAME are LGPL and ship as separate DLL files. Their sources and build script are in `third_party/ffmpeg/`.

## Contact

pocket.forge01@gmail.com
