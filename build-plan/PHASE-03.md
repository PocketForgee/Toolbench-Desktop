# Phase 3 · Text, developer, security, social text and design code tools

**Goal:** 282 light tools, all pure TypeScript in the webview, built on the Text, Generator and Converter templates (plus a few Calculator ones).

| Group | Tools |
|---|---|
| Developer | 142 |
| Text & writing | 68 |
| Design | 32 |
| Security | 19 |
| Social | 18 |

**Tools:** 282, listed in `tools/phase-03.json`. By template: text 157, generator 64, converter 35, calculator 26.
**Depends on:** phase 2 · **Size:** 8–12 sessions, in batches of about 20

## Prompt

```
Start (or continue) phase 3 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-03.md and context/LOG.md, then open context/TOOLS.md at "Phase 3". Take the next batch of ~20 unticked tools in the batch order below. For each: ToolDef + ≥3 examples + reference check + fuzz, then tick. Update context/LOG.md at the end of the session.
```

## Batch order (shared helpers first, so later batches are small)

1. **Encoders and decoders:** Base64, URL, HTML, Unicode, hex, binary, punycode, JWT decode, and so on. Shared helper: `src/tools/_lib/codec.ts`.
   - Round-trip property tests for every encode/decode pair.
2. **Formatters and minifiers:** JSON, XML, YAML, SQL, CSS, JS, HTML, GraphQL, Markdown. Load `prettier/standalone` with only the needed plugins, plus `sql-formatter`, `terser` and `sucrase`, each lazy-loaded per tool.
   - Formatters must be idempotent: format(format(x)) = format(x).
3. **Converters:** JSON ↔ YAML/TOML/XML/CSV-as-text, JSON → code types (Go, Rust, Python, Kotlin, Java, C#, Swift, Zod, TypeScript), cURL → code, number bases, timestamps, colours.
   - Generated code must parse. Check this with each language's grammar in tests where a JS parser exists: TS via `typescript`, the rest via snapshot plus manual review of 3 samples.
4. **Generators:** UUID/ULID/Nano ID, passwords and passphrases (reuse the pilot), hashes (`sha2`, `md5`, `blake3`). Hashes run in WASM-free pure TS or through one Rust command for files over 50 MB. Also lorem, QR (`qrcode`), barcodes (`jsbarcode`), mock data.
   - Randomness comes from `crypto.getRandomValues` only. Test length, alphabet and uniqueness over 10k samples.
5. **Text and writing:** case, counters, cleaners, sort and dedupe lines, extractors (URLs, emails, numbers, hashtags), diff (in a Worker for big inputs), readability, word frequency, NATO/Braille/transliteration, emoji and kaomoji pickers.
6. **Security:**
   - Password strength via `zxcvbn-ts` (lazy).
   - Hash identifier.
   - HMAC, bcrypt and Argon2 through the Rust engine (`argon2`, `bcrypt` crates).
   - PGP via `rpgp` in Rust.
   - Certificate/CSR via `x509-parser` and `rcgen`.
   - URL cleaner, token inspector, phishing URL inspector (offline heuristics only), email header analyzer.
   - `password-breach-check` is an **online** tool. It must open offline and say "Needs internet to check against the breach list. Nothing else leaves the phone." The network decision is in phase 10.
7. **Design code tools:** gradients, shadows, border radius, type scale, contrast checker (WCAG maths with tests), palette, tint and shade, colour harmony, Tailwind scale, CSS grid/flex generators, cubic-bezier, SVG optimizer/viewer/inspector, SVG to JSX, icon library browser (Lucide subset, bundled), fonts preview.
8. **Social text:** character counters per platform (limits written down with their source in comments), caption and line-break formatters, hashtag tools, WhatsApp link and formatter, YouTube chapters.

## Phase-specific rules

- **Inputs:** paste, Open file (`.txt`, `.json`, and so on), or Send to from another tool. **Outputs:** Copy, Save as file, Share (Android share sheet), Send to.
- **Large text:** inputs above 1 MB move the work to a Worker and show progress. Any tool must handle a 10 MB input without freezing the UI.
- **Live result:** text tools update the result while typing, debounced to 150 ms. Show the error inline, on the input, as the user types.

## Gate (adds to 00-RULES §7)

- [ ] All 282 are ticked. Fuzz runs are green for all of them.
- [ ] The JS for the startup chunk is still ≤ 200 KB gzip. Each tool chunk is ≤ 150 KB gzip, or the exception is listed in context/LOG.md.
- [ ] Search finds every phase 3 tool by its name and by at least one keyword (automated test over the registry).
