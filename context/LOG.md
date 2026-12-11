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

## 2026-12-12 · Phase 2: shell, platform and 7 pilot tools (built, awaiting the user's tests)

- **Built:** catalog/registry/search (`src/core`), SQLite store (`crates/engine/src/db.rs`: recents, pins, settings, tracker, pipelines, presets) behind typed Tauri commands, Zustand app state, TanStack Router (hash history), shell screens from 07-android (Home, Browse, Group, Search, Library, Settings, tool screen), UI kit (`src/ui/kit.tsx`, `feedback.tsx`) with `/dev/ui`, templates TextTransform, Generator, Calculator, Converter, Tracker, FileTransform. Kotlin plugin: pickFiles, openFd (detached fd), createDocument, saveToDownloads, share/VIEW intake (`takeShared` + `shared` event). Rust jobs (`src-tauri/src/jobs.rs`): rayon pool (≤4), Channel progress, cancel, probe/thumbnail, estimate, copy to fd. Engine: `image.rs` (decode with EXIF orientation, Lanczos3 resize, mozjpeg/libwebp/oxipng), `archive.rs` (ZIP). Pipeline: Send to by IO type, handoff, pipeline offered on the 2nd use. Open with sheet. E2E script extended (Home, search, Word Counter, back, recents).
- **Pilot tools (ticked):** word-counter, password-generator, emi-calculator, unit-converter, habit-tracker, image-compressor, zip-creator.
- **New packages:** runtime npm `zustand` 5.1 (MIT), `@tanstack/react-router` 1.171 (MIT). Dev npm `happy-dom` 21 (MIT), `@testing-library/react` 16 (MIT). Rust: `rusqlite` 0.44 bundled (MIT; SQLite public domain), `image` 0.25.10 jpeg/png/webp (MIT/Apache), `fast_image_resize` 6.2 (MIT/Apache), `mozjpeg` 0.10.13 (IJG/Zlib/BSD-3), `webp` 0.3.1 (MIT/Apache; libwebp BSD-3), `oxipng` 10.2.1 no zopfli (MIT; libdeflate MIT), `zip` 9.9 deflate via zlib-rs (MIT), `rayon` 1 (MIT/Apache); Tauri feature `protocol-asset`. Android: `androidx.activity:activity-ktx` 1.10.1 in the plugin (already in the app). Per-crate size not measured; together they add 4.5 MB to the APK.
- **Checks green:** typecheck, lint, Vitest 52 (search, tool examples, 200-run fuzz per light tool, UI render), `cargo test -p engine` 16, clippy `-D warnings` on toolkit/engine/plugin (host).
- **APK:** release arm64 **10.29 MB** unsigned / 10.35 MB signed (phase 1: 5.80). No INTERNET permission. minSdk 26, targetSdk 36, arm64-v8a only, `zipalign -c -P 16` OK. `out/ToolKit-0.1.0-phase2-arm64-release-testsigned.apk` (debug key). Web: startup JS 145 KB gzip, each tool chunk ≤ 1.7 KB gzip.
- **Environment:** NDK 27.1.12297006 is missing 19 files (`arm_neon.h`, `arm_sve.h`, `arm_mve.h`, ...); user `NDK_HOME` now points at `ndk\27.0.12077973` (complete, r27). Cargo output moved to `D:\dev\cargo-target` (user `CARGO_TARGET_DIR`), per the user: storage on D:. Build log `D:\dev\build-phase2.log`.
- **Fuzz found and fixed:** `UNITS["constructor"]` hit the prototype; a malformed date threw `RangeError` in the habit tracker.
- **Not done (the user tests):** everything on a phone: share to app, Save to Downloads, picker, thumbnails, Android back, cold start, `pnpm e2e:android` (needs a debug build). Android clippy not run (host only).
- **Known:** back gesture does not close an open sheet or dialog first; it navigates. Version name is still 0.1.0. Rust panics abort (release `panic = "abort"`); decode inputs are size-capped so libjpeg's error path cannot fire.

## 2026-12-12 · Phase 3: light tools, batches 1–2 (in progress)

- **Batch 1, developer encoders (21):** base64 encode/decode, URL encode/decode, HTML entities both ways, hex both ways, text⇄binary/octal/ASCII codes/code points, Unicode escapes, Base32, ROT13/47, Morse, Punycode/IDN, JWT decoder, string-literal escaper, regex escape, Unicode character inspector. Shared `src/tools/_lib/codec.ts` (RFC 4648 and RFC 3492 vectors in `tests/codec.test.ts`; 32 tool-level round trips in `tests/roundtrip.test.ts`).
- **Batch 2, formatters and minifiers (20):** SQL format/minify, YAML, XML format/validate, HTML format/minify, CSS format/minify, GraphQL, JavaScript beautify/minify, TypeScript to JavaScript, Markdown formatter, strip HTML tags, regex tester/match extractor/splitter/patterns, HTTP status codes. Own code for XML, HTML minify, CSS and SQL minify (`_lib/markup.ts`, `_lib/minify.ts`). `tests/formatters.test.ts`: idempotence for every formatter, minified text formats the same as the original, minified JS computes the same, 200 random XML trees.
- **Template:** text tools get Open file (Rust `read_text`, 10 MB, UTF-8), Share (Kotlin `shareText`, ACTION_SEND, 400 KB cap), 150 ms debounce, a Worker above 1 MB (`src/core/liverun.ts`, `src/workers/tool.worker.ts`), a `text` option field, and `worker: true` for user regexes (stopped after 4 s).
- **Search:** ToolDef keywords go to `src/core/keywords.json` (written by `tests/keywords.test.ts`, checked in CI) and are scored by `search.ts`. The gate test finds every built tool by name (top 3) and by one keyword (top 50).
- **New packages (runtime npm, each lazy-loaded by its tools only):** `prettier` 3.10.2 standalone with postcss/html/babel/estree/markdown/graphql plugins (MIT), `sql-formatter` 15.10.0 (MIT), `terser` 5.51.4 (BSD-2-Clause), `sucrase` 3.35.1 (MIT), `yaml` 2.9.1 (ISC). Gzip of the lazy chunks: terser 133 KB, prettier markdown 93, babel 81, sql-formatter 75, estree 63, html 52, postcss 44, sucrase 44, yaml 30, prettier core 27, graphql 13. About 660 KB gzip in all; none is in the startup chunk.
- **Budget exceptions (each chunk ≤ 150 KB, but a tool loads several):** HTML Formatter loads about 267 KB gzip (prettier + html + postcss + babel + estree, for inline CSS and scripts); JavaScript Beautifier and TypeScript to JavaScript about 171 KB (+44 KB sucrase).
- **Batch 3, converters (20):** JSON↔XML, TOML↔JSON, NDJSON, JSON to Go/Pydantic/Rust/Kotlin/Java/C#/Swift/Zod (`_lib/jsontypes.ts`), cURL to fetch/axios/Python (`_lib/http.ts`, `_lib/shell.ts`), number bases (BigInt), timestamps, Unix time, IP addresses (`_lib/ip.ts`), line endings and tabs, text encodings (mojibake repair), docker run↔Compose, SVG to JSX. Stat results are now tap-to-copy. `tests/converters.test.ts`: JS/TS output parses with TypeScript's parser (Zod over 200 random JSON samples), snapshots for the other seven languages (reviewed by hand), round trips for NDJSON, TOML, XML, bases, IPs, encodings, curl and Compose.
- **New package:** `smol-toml` 1.9.1 (BSD-3-Clause), lazy chunk under 10 KB gzip.
- **Measured (batch 3):** startup JS 152 KB gzip (gate 200). Vitest 641 green.
- **Batch 4, generators (20):** UUID v4/v7, Nano ID, ULID (monotonic), random strings, hex and Base64 keys, framework secret keys, PINs (weak patterns skipped), EFF passphrases, hashes (MD5 to BLAKE3, CRC-32), HMAC, TOTP (RFC 6238), JWT HS256/384/512 signer, slugs, mock JSON, lorem ipsum, key pairs (ECDSA, Ed25519, X25519, RSA as PEM or JWK), RSA PKCS#8/PKCS#1, SSH keys in OpenSSH format, SQL IN lists. Shared: `_lib/random.ts` (crypto.getRandomValues only; the password pilot now uses it), `_lib/hash.ts`, `_lib/keys.ts`. Hash, HMAC, slug, JWT and SQL IN take text, so they use the text template. Generator output over 120 characters shows at 13px.
- **Tests:** `tests/generators.test.ts`: 10k samples per id/key generator (shape, no repeats, even alphabet), chi-square on the random index, PIN digit spread, RFC 6238 vectors (SHA-1/256/512), key pairs and RSA keys read back by Node crypto, SSH keys read back by `ssh-keygen -y` with matching fingerprints. The fuzz test's timeout is now 60 s (200 real RSA keys).
- **New package:** `@noble/hashes` 2.5.0 (MIT, audited, 932 KB unpacked; lazy chunks: legacy 3.2, sha2 2.6, sha3 2.4, blake3 3.3, hmac 0.7 KB gzip).
- **New data:** `src/tools/_lib/eff-large-wordlist.txt`, the EFF large wordlist (7,776 words, CC BY 3.0 US, eff.org/dice), lazy chunk 25 KB gzip. Credit it on the About screen in phase 10.
- **Device note:** Ed25519 and X25519 need WebCrypto support in the WebView (Chromium 137+). On an older WebView the tools say so and suggest ECDSA or RSA.
- **Measured (batch 4):** startup JS 154 KB gzip. Vitest 816 green.
