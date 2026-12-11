# Phase 7 · Data and files

**Goal:** spreadsheet and structured-data tools that handle a 500 MB CSV on a phone, plus archive tools that open what people receive.

**Tools:** 79, listed in `tools/phase-07.json`:
- **Data, 58.** Includes the CSV Studio and JSON Studio studios.
- **Files, 21.** Archives, file inspector and type detector, encrypt/decrypt file, splitter/joiner, DOCX/PPTX viewers, Wi-Fi transfer, office metadata remover. The 6 desktop-only file tools are excluded.

**Depends on:** phase 2 · **Size:** 6–8 sessions

## Prompt

```
Start (or continue) phase 7 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-07.md and context/LOG.md, then open context/TOOLS.md at "Phase 7". Build the data engine step first if not done, then the next ~15 tools. Update context/LOG.md at the end of the session.
```

## Step 0: data and archive engines

- **`crates/engine/data`:**
  - `csv` (streaming, delimiter sniffing, encoding detection via `encoding_rs`);
  - `calamine` (read xlsx/xls/ods) and `rust_xlsxwriter`;
  - `rusqlite` (in-memory import for "Query CSV with SQL");
  - `serde_json` streaming.
  - Parquet: read-only with `parquet` minimal features. Measure the size and ask the user if it is over 1.5 MB.
- **Table viewer** (TanStack Virtual): 1M rows scroll smoothly. Rows load in pages from Rust; the webview never holds the whole file.
- **`crates/engine/archive`:**
  - `zip` (including AES), `sevenz-rust`, `tar`, `flate2`, `zstd`.
  - **`unrar` extract-only**: licence note in context/LOG.md.
  - Streaming extraction to a user-picked folder (SAF tree URI) with zip-slip protection: reject `..` and absolute paths.

## Batch order

1. **CSV core:** viewer/analyzer, cleaner, validator, formatter, delimiter/TSV converters, column editor, splitter/merger, sort and filter, dedupe, missing-value analyzer, sample and shuffle, anonymizer (PII masking with a stated rule list), fuzzy match.
2. **Conversions:** CSV ↔ JSON/Excel/SQL inserts/XML, Excel ↔ JSON, vCard ↔ CSV, ICS → CSV, NDJSON, mock data.
3. **Analysis:** pivot table, frequency/histogram, charts (uPlot; chart rules from `DESIGN.md`: one accent, muted grid), Query CSV with SQL, CSV join (VLOOKUP), SQLite viewer, Parquet viewer.
4. **JSON tools:** JSON Studio (tree + text, JSONPath via `jsonpath-plus`, schema validate), diff, flatten/unflatten.
5. **Archives:** ZIP extractor/creator (pilot exists), encrypted ZIP, RAR/7z/TAR.GZ extractors, TAR.GZ creator, archive browser (list without extracting).
6. **Files:** file inspector and type detector (magic bytes table), hash a file, encrypt/decrypt file (AES-GCM + Argon2 key, versioned format with tests), splitter and joiner, DOCX/PPTX viewers (`docx-preview` / own renderer, read-only), office metadata remover, duplicate file finder (in a picked folder), batch rename.
7. **Wi-Fi File Transfer:**
   - A local `axum` server on the LAN only, with a QR code holding a one-time token.
   - It stops automatically when the screen closes.
   - **This is the only tool that opens a socket.** It is LAN only, and the network permission decision is shared with phase 10. Ask the user before building it.

## Tests

- **Fixtures:**
  - CSVs: UTF-8 BOM, UTF-16, Latin-1, semicolon, quoted newlines, ragged rows, 1-column, header-only, and a 500 MB generated file (made by a script, not committed);
  - XLSX with formulas, dates and merged cells;
  - zip-slip archive, AES zip, RAR5, 7z with LZMA2, corrupt archives.
- **Round trips:** CSV → JSON → CSV equality; xlsx write → read equality.
- **Security tests:** zip-slip refused, and a zip bomb is refused by a size and ratio guard.

## Gate (adds to 00-RULES §7)

- [ ] All 79 are ticked.
- [ ] A 500 MB CSV opens to its first rows in under 2 s and filters in a streaming way on the real phone, within the memory cap.
- [ ] Extracting a 2 GB zip streams to storage without a memory spike.
