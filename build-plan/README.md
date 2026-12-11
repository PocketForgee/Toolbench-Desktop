# Build plan: Ultimate Tool Kit (Android first)

This folder is the full build, written as prompts. Run the phases **in order, one phase at a time**. Each phase ends at a gate, and the user approves the gate before the next phase starts.

| File | What it is |
|---|---|
| `00-RULES.md` | The rules every phase obeys: locked stack, repo layout, tool contract, Definition of Done, working rules |
| `PHASE-01.md` … `PHASE-10.md` | One prompt per phase: goal, steps, deliverables, tests, gate |
| `../context/` | Living state: `PROGRESS.md`, `TOOLS.md` checklist (ticked with `node tools/progress.mjs done <id>`), `LOG.md`, `DECISIONS.md` |
| `tools/phase-NN.json` | The exact tools for each phase (id, name, group, template, flags) |
| `tools/desktop-later.json` | The 9 Windows-only tools, built in the Windows plan |

Regenerate the tool split after any catalog change with `node tools/plan-phases.mjs`.

## The 10 phases

| # | Phase | Tools | What it proves |
|---|---|---|---|
| 1 | Foundation | 0 | Toolchain, scaffold, tokens, CI, the Rust engine on Android, an empty app on a real phone |
| 2 | Shell, platform and pilots | 7 | All shell screens, registry, SQLite, jobs and progress, file I/O, share target, Send to, and one tool per template |
| 3 | Text, developer, security, design code | 282 | Text, Generator and Converter templates at scale, all pure TS |
| 4 | Calculators, converters, everyday numbers | 270 | Calculator template at scale, with reference-checked formulas |
| 5 | Images | 131 | Rust image engine, batch jobs, HEIC/AVIF via Android `ImageDecoder` |
| 6 | PDF and documents | 97 | PDFium + lopdf + qpdf on Android, document generators |
| 7 | Data and files | 79 | CSV/Excel/JSON/SQLite engines, archives |
| 8 | Media | 65 | FFmpeg (LGPL) with MediaCodec on Android |
| 9 | Studios, trackers, device | 60 | Hand-built studios, SQLite trackers, sensors and torch |
| 10 | Hardening and Play release | 0 new | Full regression, performance, accessibility, size, signed AAB, store listing |
| | **Android total** | **991** | Plus 9 Windows-only tools later, for 1,000 in all |

## How to start a phase

Tell Claude: **"Start phase N"**. Or paste the Prompt block from the top of `PHASE-0N.md`. Claude reads `context/PROGRESS.md`, `00-RULES.md`, `DESIGN.md`, the phase file and `context/LOG.md`, then works step by step.

A long phase spans many sessions. Each session resumes from `context/` (see `context/README.md`).
