// Runs a light tool off the main thread, for inputs over 1 MB (PHASE-03: no freeze on 10 MB).
import { loadTool } from "../core/registry";
import { ToolError, type RunContext } from "../core/types";

const ctx: RunContext = {
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new ToolError("This tool can't run its engine part here.")),
};

self.onmessage = async (e: MessageEvent<{ id: string; input: unknown; opts: Record<string, unknown> }>) => {
  const { id, input, opts } = e.data;
  try {
    const def = await loadTool(id);
    if (!def) throw new ToolError(`No tool ${id}.`);
    self.postMessage({ ok: true, out: await def.run(input, opts, ctx) });
  } catch (err) {
    self.postMessage({
      ok: false,
      tool: err instanceof ToolError,
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
