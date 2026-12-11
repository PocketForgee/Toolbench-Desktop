# Graph Report - Ultimate_Tool_Kit  (2026-12-11)

## Corpus Check
- 33 files · ~52,470 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: (none) 1)

## Summary
- 259 nodes · 390 edges · 13 communities
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 50 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Prototype flow sessions
- Rules and release governance
- Design system components
- Tool contract and pipeline
- Locked stack and toolchain
- Prototype flow test
- Progress, pilots, numbers and images
- Prototype engine
- Progress script internals
- Catalog builder
- Direction and scope
- Text, data and archives
- Media and licensing

## God Nodes (most connected - your core abstractions)
1. `CompressorSession` - 20 edges
2. `Definition of Done: one phase (gate)` - 15 edges
3. `Phase 2: Shell, platform and pilot tools` - 14 edges
4. `PdfSession` - 11 edges
5. `Phase 1: Foundation` - 11 edges
6. `Chaining: Send to, chain line, Pipelines` - 10 edges
7. `Rust engine crate (crates/engine)` - 10 edges
8. `Sketchbook desktop home (Windows layout)` - 9 edges
9. `Locked stack` - 8 edges
10. `Repository layout` - 8 edges

## Surprising Connections (you probably didn't know these)
- `UI kit src/ui` --implements--> `Component specs (buttons, keycap, chip, segmented, slider, card, sheet, toast...)`  [INFERRED]
  build-plan/PHASE-02.md → DESIGN.md
- `Primary flow: compress then Images to PDF` --conceptually_related_to--> `Chaining: Send to, chain line, Pipelines`  [INFERRED]
  prototypes/index.html → DESIGN.md
- `Local woff2 fonts (Inter, Caveat, SIL OFL)` --semantically_similar_to--> `Ultimate Tool Kit (1,000 on-device tools, no account/upload/ads/AI)`  [INFERRED] [semantically similar]
  DESIGN.md → build-plan/00-RULES.md
- `Five UI directions chooser` --conceptually_related_to--> `Sketchbook design direction`  [INFERRED]
  prototypes/index.html → DESIGN.md
- `Drop area with drawn papers` --implements--> `Drop area with three drawn papers`  [INFERRED]
  prototypes/06-sketchbook/index.html → DESIGN.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Chaining / Send to flow across design and tool contract** — design_chaining, build_plan_00_rules_io_type, build_plan_00_rules_tooldef, build_plan_00_rules_sqlite_storage, design_ui_states [INFERRED 0.85]
- **Locked stack layers** — build_plan_00_rules_tauri_2, build_plan_00_rules_react_ui_stack, build_plan_00_rules_engine_crate, build_plan_00_rules_android_plugin, build_plan_00_rules_sqlite_storage [EXTRACTED 1.00]
- **10-phase Android build plan** — build_plan_readme_phase_1_foundation, build_plan_readme_phase_2_shell, build_plan_readme_phase_3_text_dev, build_plan_readme_phase_4_calculators, build_plan_readme_phase_5_images, build_plan_readme_phase_6_pdf, build_plan_readme_phase_7_data_files, build_plan_readme_phase_8_media, build_plan_readme_phase_9_studios, build_plan_readme_phase_10_release [EXTRACTED 1.00]
- **Rust engine crates built phase by phase** — build_plan_phase_05_image_engine, build_plan_phase_06_pdf_engine, build_plan_phase_07_data_engine, build_plan_phase_07_archive_engine, build_plan_phase_08_ffmpeg_build [EXTRACTED 1.00]
- **Gates that stop for the user** — build_plan_phase_06_qpdf_gate, build_plan_phase_08_ffmpeg_report_gate, build_plan_phase_07_wifi_transfer, build_plan_phase_10_network_decision, build_plan_phase_10_user_uploads [EXTRACTED 1.00]
- **Files that carry state between sessions** — context_progress, context_tools_checklist, context_status_json, context_log, context_decisions [EXTRACTED 1.00]
- **Compressor to PDF chain** — prototypes_07_android_app_compressor, prototypes_07_android_app_to_pdf, prototypes_07_android_app_library, design_chaining [EXTRACTED 1.00]

## Communities (13 total, 0 thin omitted)

### Community 0 - "Prototype flow sessions"
Cohesion: 0.10
Nodes (3): CompressorSession, Emitter, PdfSession

### Community 1 - "Rules and release governance"
Cohesion: 0.10
Nodes (24): context/ living state (PROGRESS, TOOLS, LOG, DECISIONS), Definition of Done: one phase (gate), Repository layout, 00 Rules for every phase, Ultimate Tool Kit (1,000 on-device tools, no account/upload/ads/AI), Device matrix, Phase 10: Hardening and Play release, Windows plan after phase 10 (+16 more)

### Community 2 - "Design system components"
Cohesion: 0.09
Nodes (28): Share target and Open with sheet, Accessibility (focus ring, aria, role=status, keyboard), Android layout (app bar 64, bottom nav 72, action bar, 480 max), Colour tokens (paper, card, raised, ink, accent, ok, bad...), Motion rules (single --ease curve, durations, reduced motion), Navigation model (Windows sidebar, Android bottom nav), Ctrl K / search palette (combobox), 4px spacing grid (+20 more)

### Community 3 - "Tool contract and pipeline"
Cohesion: 0.10
Nodes (23): IO type (drives Send to matching), RunContext (signal, progress, engine), SQLite storage via rusqlite (owned by Rust), Definition of Done: one tool, Tool templates (TextTransform, Calculator, Converter, Generator, FileTransform, Tracker), ToolDef contract (tool as data), src/core/pipeline.ts (Send to), src/core/registry.ts (+15 more)

### Community 4 - "Locked stack and toolchain"
Cohesion: 0.12
Nodes (16): Kotlin Tauri plugin (android-plugin/), Rust engine crate (crates/engine), Locked stack, React 19 + TypeScript + Vite + Tailwind v4 UI, Tauri 2 shell, Windows dev toolchain (rustup, NDK r27, JDK 21, Node 22, pnpm), scripts/e2e-android.mjs (Playwright over CDP), engine_version command (+8 more)

### Community 5 - "Prototype flow test"
Cohesion: 0.09
Nodes (14): { chromium }, problems, require, ROOT, server, TYPES, VIEWPORTS, dir (+6 more)

### Community 6 - "Progress, pilots, numbers and images"
Cohesion: 0.12
Nodes (14): tools/progress.mjs (tick tools in context/TOOLS.md), Seven pilot tools, Phase 4: Calculators and converters (270), src/tools/_lib/units.ts factor table, crates/engine/image, Phase 5: Images (131), Shared business document engine, Phase 6: PDF and documents (97) (+6 more)

### Community 7 - "Prototype engine"
Cohesion: 0.17
Nodes (8): compressAll(), encode(), estimate(), imagesToPdf(), loadPdfLib(), score(), search(), targetSize()

### Community 8 - "Progress script internals"
Cohesion: 0.14
Nodes (13): a, all, androidAll, b, byId, [cmd, ...args], lists, PHASES (+5 more)

### Community 9 - "Catalog builder"
Cohesion: 0.16
Nodes (12): add(), counts, FEATURED, ids, md, NEW_TO_CAT, parity, REGION (+4 more)

### Community 10 - "Direction and scope"
Cohesion: 0.17
Nodes (7): AtmosSketch (paper/ink/pastel and navy dark reference), jellykit (layout reference / competitor), unslop method (Damir Sokolovsky, CC BY 4.0), 21 new-tool categories (Student, Math, Finance, ...), 449 new tools beyond parity, Five UI directions chooser, Primary flow: compress then Images to PDF

### Community 11 - "Text, data and archives"
Cohesion: 0.17
Nodes (8): src/tools/_lib/codec.ts, Phase 3: Text, developer, security, design code (282), crates/engine/archive, crates/engine/data, Phase 7: Data and files (79), Wi-Fi File Transfer (axum, LAN only), Phase 3: Text, developer, security, design code (282), Phase 7: Data and files (79)

### Community 12 - "Media and licensing"
Cohesion: 0.40
Nodes (4): Job runner with progress and cancel, FFmpeg 7 LGPL minimal build, Phase 8: Media (65), Phase 8: Media (65, FFmpeg LGPL + MediaCodec)

## Knowledge Gaps
- **23 isolated node(s):** `unslop method (Damir Sokolovsky, CC BY 4.0)`, `Shape and depth (radii, nested radius, no rest shadows)`, `Tauri 2 shell`, `Windows dev toolchain (rustup, NDK r27, JDK 21, Node 22, pnpm)`, `tools/plan-phases.mjs (regenerate tool split)` (+18 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 95 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Phase 2: Shell, platform and pilot tools` connect `Tool contract and pipeline` to `Rules and release governance`, `Design system components`, `Media and licensing`, `Progress, pilots, numbers and images`?**
  _High betweenness centrality (0.163) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Definition of Done: one phase (gate)` (e.g. with `Definition of Done: one tool` and `Phase 10: Hardening and Play release`) actually correct?**
  _`Definition of Done: one phase (gate)` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `unslop method (Damir Sokolovsky, CC BY 4.0)`, `Shape and depth (radii, nested radius, no rest shadows)`, `Tauri 2 shell` to the rest of the system?**
  _23 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Prototype flow sessions` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._
- **Why does `Definition of Done: one phase (gate)` connect `Rules and release governance` to `Tool contract and pipeline`, `Locked stack and toolchain`, `Progress, pilots, numbers and images`, `Text, data and archives`, `Media and licensing`?**
  _High betweenness centrality (0.133) - this node is a cross-community bridge._
- **Should `Rules and release governance` be split into smaller, more focused modules?**
  _Cohesion score 0.0989247311827957 - nodes in this community are weakly interconnected._
- **Why does `Chaining: Send to, chain line, Pipelines` connect `Tool contract and pipeline` to `Rules and release governance`, `Direction and scope`, `Design system components`?**
  _High betweenness centrality (0.131) - this node is a cross-community bridge._