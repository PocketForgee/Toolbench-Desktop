// Runs a light tool off the main thread, for inputs over 1 MB (PHASE-03: no freeze on 10 MB).
import { ToolError, type RunContext, type ToolDef } from "../core/types";

// Only text-shaped tools can get a 1 MB+ input, so only they are bundled here: the worker is a separate build
// and would otherwise carry a second copy of every tool and data file (it was 8 MB). Data-heavy word tools
// take short inputs and stay out. A tool missing here runs on the main thread instead (liverun).
const modules = import.meta.glob<{ default: ToolDef<unknown, unknown, Record<string, unknown>> }>([
  "../tools/text/*.ts",
  "../tools/developer/*.ts",
  "!../tools/text/anagram-solver-and-word-unscrambler.ts",
  "!../tools/text/rhyme-finder.ts",
  "!../tools/text/spell-checker-offline-dictionaries.ts",
  "!../tools/text/emoji-picker-and-search.ts",
  "!../tools/text/text-to-speech.ts",
  "!../tools/developer/keyboard-inspector.ts",
  "!../tools/developer/websocket-client.ts",
  // Formatters built on prettier, terser, sucrase or sql-formatter: big source files are rare, the libraries are not small.
  "!../tools/text/markdown-formatter.ts",
  "!../tools/developer/css-formatter.ts",
  "!../tools/developer/graphql-formatter.ts",
  "!../tools/developer/html-formatter.ts",
  "!../tools/developer/javascript-beautifier.ts",
  "!../tools/developer/javascript-minifier.ts",
  "!../tools/developer/sql-formatter.ts",
  "!../tools/developer/typescript-to-javascript.ts",
  "!../tools/developer/xml-formatter.ts",
]);
const loadTool = async (id: string) => {
  const hit = Object.entries(modules).find(([p]) => p.endsWith(`/${id}.ts`));
  return hit ? (await hit[1]()).default : null;
};

const ctx: RunContext = {
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new ToolError("This tool can't run its engine part here.")),
};

self.onmessage = async (e: MessageEvent<{ id: string; input: unknown; opts: Record<string, unknown> }>) => {
  const { id, input, opts } = e.data;
  try {
    const def = await loadTool(id);
    if (!def) {
      self.postMessage({ ok: false, missing: true });
      return;
    }
    self.postMessage({ ok: true, out: await def.run(input, opts, ctx) });
  } catch (err) {
    self.postMessage({
      ok: false,
      tool: err instanceof ToolError,
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
