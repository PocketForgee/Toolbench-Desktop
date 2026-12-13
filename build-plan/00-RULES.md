# 00 · Rules for every phase

Read this file in full at the start of **every** phase. When it disagrees with a phase file, this file wins. When this file disagrees with `DESIGN.md` on anything visual, `DESIGN.md` wins.

---

## 1. What we are building

**Ultimate Tool Kit**: 1,000 everyday tools that run entirely on the device. There is no account, no upload, no ads and no AI.

- **Android ships first** (this plan, phases 1–10). Windows follows from the same codebase in a later plan.
- **991 tools are built for Android.** The 9 tools that only make sense on Windows are listed in `build-plan/tools/desktop-later.json`.
- **The edge over jellykit:**
  - Ctrl K / search for everything.
  - Chaining: Send to the next tool, plus Pipelines.
  - Better UX: `DESIGN.md`.
  - More tools.

---

## 2. Locked stack (do not change without the user's approval)

| Layer | Choice |
|---|---|
| Shell | **Tauri 2**. Android output is an AAB/APK through `tauri android`. Windows later. |
| UI | **React 19** + React Compiler, **TypeScript** (strict), **Vite**, **Tailwind v4** (tokens from `DESIGN.md` §15 as CSS variables) |
| UI libraries | TanStack Router (one lazy route per tool), TanStack Virtual, Zustand, Radix primitives, uPlot |
| Engine | Rust workspace crate `crates/engine`, with no Tauri dependency, plus `rayon` and `tokio`. It compiles for `aarch64-linux-android` and `x86_64-linux-android`. |
| Android native | Kotlin Tauri plugin `android-plugin/` handles: SAF pick/save as file descriptors, share target, sensors, torch, camera, HEIC/AVIF decode via `ImageDecoder`, and MediaCodec hints. |
| Storage | SQLite through `rusqlite` (bundled), owned by Rust. It holds recents, pins, settings, trackers, presets and pipelines. Never use IndexedDB or localStorage in the app. |
| Light tools | Pure TypeScript in the webview, with no IPC: text, calculators, converters and generators. |
| Heavy tools | Rust commands: image, PDF, media, archive, crypto, large data, file system. |

### Toolchain (Windows dev machine)

- Rust stable via `rustup`. Add the targets `aarch64-linux-android` and `x86_64-linux-android`.
- Android SDK (platform 35+), **NDK r27 or newer**, and `cmdline-tools`.
- `JAVA_HOME` set to **JDK 21**: the Android Studio JBR. JDK 24 is installed, but AGP may reject it.
- Node 22+ and **pnpm**.
- An emulator (Pixel, API 35) plus one real low-end arm64 phone for every phase gate.

---

## 3. Repository layout

```
/                       # Tauri app root (pnpm)
  DESIGN.md             # locked visual spec
  build-plan/           # this plan, tools/phase-NN.json
  context/              # living state: PROGRESS, TOOLS checklist, LOG, DECISIONS
  prototypes/           # reference prototypes (06-sketchbook, 07-android): read-only
  src/
    core/               # registry.ts, types.ts, pipeline.ts, jobs.ts, ipc.ts, store/
    design/             # tokens.css, fonts/ (Inter, Caveat woff2), icons.ts (from prototypes/shared/flow.js ICON)
    shell/              # AppBar, BottomNav, ActionBar, Home, Browse, Group, Search, Library, Settings, OpenWithSheet
    ui/                 # Button(.ink), Chip, Segmented, Slider, Card, ListRow, Tile, Sheet, ConfirmDialog, Toast, Progress, DropArea, Papers…
    templates/          # TextTransform, Calculator, Converter, Generator, FileTransform, Tracker
    studios/            # hand-built tools (phase 9 and the studios inside 5–7)
    tools/<category>/<id>.ts   # one ToolDef per tool
    workers/            # Web Workers for medium JS work
  src-tauri/            # Tauri app: commands, job queue, channels, plugin registration
  crates/engine/        # image/ pdf/ media/ archive/ crypto/ data/ fs/ db/  (pure Rust, `cargo test`)
  android-plugin/       # Kotlin Tauri plugin
  fixtures/             # small golden input files; generators for big ones
  tests/                # vitest (tools, templates), e2e (Playwright over CDP to the Android WebView)
```

---

## 4. The tool contract

Every tool is **data**: one `ToolDef` file. The shell renders it through a template.

```ts
export type IO = "none" | "text" | "number" | "json" | "csv" | "image[]" | "pdf" | "pdf[]" | "file[]" | "audio" | "video" | "archive";

export interface ToolDef<I = unknown, O = unknown, Opt = Record<string, unknown>> {
  id: string;                 // = catalog id, kebab-case, never changes
  name: string;               // = catalog name
  category: Category;         // one of the 21 groups in DESIGN.md §2.2 ORDER
  template: "text" | "calculator" | "converter" | "generator" | "file" | "tracker" | "studio";
  keywords: string[];         // words people type (see engine.js SYNONYMS)
  io: { in: IO; out: IO };    // drives Send to: only tools whose `in` matches `out` are offered
  options?: OptionSchema<Opt>;// rendered by the template: slider, chips, segmented, number, select, toggle
  platforms: ("android" | "windows")[];
  online?: boolean;           // only 3 tools: they must still open offline and say what is missing
  region?: "IN" | "US" | "UK";
  run(input: I, opts: Opt, ctx: RunContext): Promise<O>;   // pure; heavy tools call ctx.engine(...)
  examples: Example<I, O, Opt>[];  // ≥ 3; they are the tool's tests (see §6)
  about: string;              // one plain sentence, shown on the tool screen and in search
}
interface RunContext { signal: AbortSignal; progress(p: number, note?: string): void; engine: EngineCall; }
```

**Rules:**
- `run()` is deterministic for the same input and options. Randomness, such as passwords and IDs, uses `crypto.getRandomValues` and is tested for shape and distribution, not exact values.
- Heavy work crosses IPC as **file descriptors or paths, never bytes as JSON**. Progress goes through `tauri::ipc::Channel`. Every job holds a cancel token.
- On Android, files come in as SAF `content://` URIs. The Kotlin plugin hands Rust a detached file descriptor (`openFileDescriptor(uri,"r").detachFd()`), which Rust opens with `File::from_raw_fd`. Save works the same way: `ACTION_CREATE_DOCUMENT`, or MediaStore Downloads → `"w"` fd. Copy to cache only when a library needs a seekable path.
- Big inputs are streamed or tiled, with a hard cap on peak memory: **256 MB on Android**.
- Previews are downscaled in Rust and shown through `convertFileSrc`. Full resolution is produced only on Save.

---

## 5. Design rules (summary: `DESIGN.md` is the spec)

- Use the tokens only, with no raw hex in components. Light is the default; dark and System are opt-in.
- Use the screens and components of `prototypes/07-android/app.html`: app bar 64, bottom nav 72, action bar on tool screens, bottom sheets, confirm dialog, toast.
- **The signature (ink outline with an offset shadow that presses flat) is only for pressable things and the drop area.**
- Every tool screen shows all states: empty → loading → ready → working (progress + Cancel) → done (result + Save + Send to) → error inline, plus a confirm before losing unsaved work.
- **Copy:** plain and specific, sentence case, no exclamation marks, real numbers in tabular figures, `−` for minus.

---

## 6. Definition of Done: one tool

Tick a tool (`node tools/progress.mjs done <id>`, which updates `context/TOOLS.md`) **only** when every line is true:

1. `ToolDef` complete: `about`, `keywords`, `io`, `options` with sensible defaults, and the correct `platforms`, `online` and `region`.
2. **At least 3 examples:** a normal case, an edge case (empty, huge, unicode, zero, negative, 1-pixel image or 1-page PDF as relevant), and an invalid input that returns a clear error message. All pass in `pnpm test`.
3. **Correctness checked against a reference:**
   - **Calculators:** values match a published formula or a second implementation to the stated precision. Note the source in a code comment.
   - **Converters:** round-trip tests (A→B→A). Formatters are idempotent.
   - **File tools:** the output re-opens with an independent reader (re-decode the image, re-parse the PDF, `ffprobe` the media, re-list the archive). Dimensions, page count, duration and entry list are as expected.
4. **No crash on garbage input.** A fuzz pass of 200 random inputs per tool (`fast-check` for TS, `proptest` for Rust) never throws an unhandled error.
5. **Every UI state** is reachable and looks right on a 360×800 screen in light and dark. Text never drops below 11px, there is no sideways scroll, and touch targets are 44px or more.
6. **Accessibility:** every control has a label, focus is visible, TalkBack reads the result, and contrast meets AA.
7. **Performance:**
   - A light tool renders its result in under 50 ms.
   - A heavy tool shows its first progress in under 300 ms and can be cancelled at any time.
   - Memory stays under the cap.
8. **Offline:** the tool works in airplane mode. The 3 `online` tools say plainly what needs a connection.
9. **Send to:** if the output type has consumers, "Send to" lists them and the handoff works.

---

## 7. Definition of Done: one phase (the gate)

- [ ] Every tool in `build-plan/tools/phase-NN.json` is ticked in `context/TOOLS.md`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `cargo test -p engine` and `cargo clippy -- -D warnings` are green.
- [ ] `pnpm tauri android build --apk --target aarch64` succeeds, and the **download size is still ≤ 45 MB** (raised from 32 MB on 2026-12-14) (report the number).
- [ ] E2E smoke (`pnpm e2e:android`) passes on the emulator. A manual pass on the real phone covers 10 random tools from this phase.
- [ ] Cold start is under 1 s on the real phone (report the number).
- [ ] No open bugs of severity P0 or P1 (crash, wrong output, data loss, blocked flow).
- [ ] `context/LOG.md` has an entry for the phase: what was built, decisions, deviations, numbers, known P2s.
- [ ] The user has seen the phase report and said to continue.

---

## 8. Working rules

- **Work in batches** of about 20 tools. For each batch: write the defs → tests → run → fix → tick. Never tick ahead of passing tests.
- **Smallest complete change:** reuse templates and components, and add no dependency for something a few lines can do. Every new crate or npm package must be listed in `context/LOG.md` with its size cost and licence (LGPL/GPL rules: FFmpeg is LGPL-only and dynamically linked; no x264/x265; rubberband is not allowed; unrar may extract only).
- **Never weaken a test to make it pass.** If a reference disagrees, find out which side is wrong and write down why.
- **Commits** are authored by the user's git identity only. Never add a `Co-Authored-By: Claude` line, a "Generated with Claude" line, or any other AI attribution. Commit at the end of each batch with a message like `phase 3: developer encoders (20 tools)`.
- **Stop and ask the user** before:
  - changing the stack or a locked design token;
  - dropping or renaming a tool;
  - adding a network call;
  - anything that grows the APK by more than 1 MB.
- **End every working session** by following "End of a session" in `context/README.md` (ticks, `PROGRESS.md`, `LOG.md`, `graphify update .`), so the next session can resume cold.
