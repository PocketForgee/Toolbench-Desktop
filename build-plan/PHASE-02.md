# Phase 2 · Shell, platform and pilot tools

**Goal:** the whole Android app frame, working end to end with real data. It also gets **one finished tool per template**, proving every pipe that later phases reuse. After this phase, adding a tool means writing a `ToolDef` file and nothing else.

**Tools:** 7, listed in `tools/phase-02.json`:

| Tool | What it pilots |
|---|---|
| `word-counter` | Text template |
| `password-generator` | Generator template |
| `emi-calculator` | Calculator template |
| `unit-converter` | Converter template |
| `habit-tracker` | Tracker template + SQLite |
| `image-compressor` | File template + Rust job |
| `zip-creator` | The Send to target |

**Depends on:** phase 1 · **Size:** 4–6 sessions

## Prompt

```
Start phase 2 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-02.md and context/LOG.md. Use prototypes/07-android/app.html as the visual and behavioural reference for every shell screen and the Image Compressor flow. Build the steps in order, test each, update context/LOG.md, and show me the gate report.
```

## Steps

1. **Catalog and registry.**
   - Move `prototypes/shared/catalog.json` to `src/core/catalog.json`. It is the source of ids, names, groups and flags.
   - `src/core/registry.ts` lazy-loads `src/tools/**/<id>.ts` through `import.meta.glob`.
   - Each tool not built yet shows the honest "not built yet" screen (only during development; the gate for phase 10 is zero of them).
   - Search uses the ranking from `prototypes/shared/engine.js` `score()` plus `SYNONYMS`, moved to `src/core/search.ts`, with tests ("compress" must rank Image Compressor first).
2. **Store (Rust + SQLite).**
   - `crates/engine/db`: migrations, tables `recents`, `pins`, `settings`, `tracker_entries`, `pipelines`, `presets`.
   - Exposed as typed Tauri commands; the front end gets a Zustand cache.
   - Default pins are the 8 from `engine.js` `PINNED`.
3. **Shell screens**, matching `07-android/app.html`:
   - AppBar, BottomNav (Home, Browse, Search, Library, Settings), ActionBar.
   - Home: search bar, Open a file, Pinned tiles, Recent, Groups.
   - Browse, Group (search inside, pin star), Search (Try chips, Recent, results).
   - Library (Recent / Pinned / Pipelines), Settings (theme Light default / Dark / System, clear recent, reset pins, About).
   - Android back button and predictive back go through TanStack Router history. Hardware back on Home exits.
4. **UI kit** (`src/ui`):
   - `.ink` Button (primary, secondary, danger, disabled), Chip, Segmented, Slider, Card, ListRow, Tile, BottomSheet, ConfirmDialog, Toast, Progress, DropArea with Papers, ResultBars, ChainLine.
   - Each gets a story-style test page at `/dev/ui` and a Vitest render test of its states.
5. **Templates** (`src/templates`):
   - TextTransform, Generator, Calculator, Converter, Tracker and FileTransform render any `ToolDef`: its options schema, every state, the result, Copy / Save / Send to.
   - FileTransform owns the batch list (thumb, status, per-file error + Remove), the live estimate, progress + Cancel, before/after, and Save / ZIP / Send to.
6. **Files on Android** (Kotlin plugin):
   - `pickFiles(mime[], multiple)` → `{uri, name, size, mime}[]`.
   - `openFd(uri, mode)` → detached fd.
   - `createDocument(name, mime)` → fd (Save), and `saveToDownloads(name, mime)` via MediaStore.
   - Rust `fs` module: `File::from_raw_fd` with RAII close.
7. **Share target.**
   - Add an `ACTION_SEND` / `ACTION_SEND_MULTIPLE` intent-filter for `*/*`.
   - The plugin emits `share-received` → the front end opens the **Open with** sheet (KINDS map from `07-android/app.html`).
8. **Jobs.**
   - `crates/engine` job runner: a queue, `rayon` pool, progress through `tauri::ipc::Channel<Progress>`, cancel by job id.
   - In the front end, `src/core/jobs.ts` wraps it with `AbortSignal`.
   - A job survives the screen being left. When it finishes, a done toast shows with "Open".
9. **Pipeline engine.**
   - `src/core/pipeline.ts` builds Send to from `io` types, hands outputs over, and shows the ChainLine.
   - A Send to pair the user repeats twice is offered as a Pipeline (saved in SQLite).
10. **Pilot tools**, each to the full Definition of Done:
    - `image-compressor` in Rust: `image` + `fast_image_resize` + `mozjpeg` (JPG), `webp` (WebP), `oxipng` (PNG).
    - The estimate encodes a quarter-area preview.
    - Output re-decodes in tests to the expected size and dimensions.
    - EXIF orientation is applied, and EXIF is kept or stripped by option (default: strip GPS).
    - `zip-creator` in Rust uses the `zip` crate with streaming writes from fds.
11. **E2E**: `pnpm e2e:android` drives the prototype's primary flow:

    Home → Search "compress" → Image Compressor → pick 7 fixtures (1 is `.txt`) → error row shown → Compress → done → Save → Send to ZIP Creator → zip saved and re-listed

## Deliverables

- Shell, UI kit, 6 templates, jobs, files, share target and pipeline.
- 7 tools ticked in `context/TOOLS.md`.

## Gate (adds to 00-RULES §7)

- [ ] Adding a new text tool needs **only** a new `src/tools/<cat>/<id>.ts`. Prove it by adding `case-converter` in under 15 minutes, then removing it again: it belongs to phase 3.
- [ ] 20 photos of 12 MP: compress all in under 8 s on the real phone. Report the number.
- [ ] Sharing an image from the Gallery app opens Tool Kit's Open with sheet.
- [ ] Rotating the phone, or putting the app in the background mid-job, loses nothing.
- [ ] TalkBack can complete the E2E flow.
