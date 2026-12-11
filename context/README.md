# Context: the living state of the build

This folder is the memory of the project. Any session, any day, starts here and can resume cold.

| File | What it holds | Who writes it |
|---|---|---|
| `PROGRESS.md` | Where we are now: phase status, counts, what's made, open questions, next step | Claude, every session. The counts block is written by the script |
| `TOOLS.md` | Checklist of all 1,000 tools by phase, ticked as each is built | Generated. Never edit by hand |
| `status.json` | Source of truth for ticks: tool id to the date it was built | `node tools/progress.mjs done <id>` |
| `LOG.md` | One entry per session: built, decided, deviated, measured | Claude, end of every session |
| `DECISIONS.md` | Every locked decision, with its date and where the detail lives | Claude, when the user decides something |

The plan itself (how to build) lives in `build-plan/`. The design spec lives in `DESIGN.md`. This folder records what has happened.

## Start of a session

1. Read `PROGRESS.md`, then the last two entries of `LOG.md`.
2. Read what the phase needs: `build-plan/00-RULES.md`, `DESIGN.md`, `build-plan/PHASE-NN.md`.
3. Find the next tools: `node tools/progress.mjs next` (or `next 5` for phase 5).
4. For "where is X" or "what uses Y" questions, query the graph before reading files: `graphify query "<question>"`.

## While working

- Tick a tool only when it passes the Definition of Done in `build-plan/00-RULES.md`:
  `node tools/progress.mjs done word-counter password-generator`
- Undo a wrong tick: `node tools/progress.mjs undo <id>`.
- A user decision goes into `DECISIONS.md` the moment it is made.

## End of a session

1. `node tools/progress.mjs` (re-renders `TOOLS.md` and the counts in `PROGRESS.md`).
2. Update `PROGRESS.md`: phase status, what's made, open questions, next step.
3. Add a `LOG.md` entry.
4. Refresh the knowledge graph: `graphify update .` (code changes, no LLM). After big doc changes, run `/graphify . --update` in Claude Code instead.

## Knowledge graph (graphify)

`graphify-out/` holds a graph of the whole project: docs, plans, prototypes and, as it grows, the app code.

- `graphify-out/graph.html`: open in a browser to explore.
- `graphify-out/GRAPH_REPORT.md`: communities, central nodes, surprising links.
- `graphify query "how does Send to pick tools"`, `graphify path "ToolDef" "Image Compressor"`, `graphify explain "DESIGN.md"`.
- `.graphifyignore` at the root keeps screenshots, vendored libs, samples and generated lists out of the graph.
