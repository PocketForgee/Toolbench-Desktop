import type { ToolDef } from "./types";

// Every built tool is one file: src/tools/<category>/<id>.ts with a default-exported ToolDef.
// Each loads lazily, so startup only pays for the catalog.
const modules = import.meta.glob<{ default: ToolDef<never, never, never> }>([
  "../tools/*/*.ts",
  "!../tools/_lib/**",
  "!../tools/**/*.test.ts",
]);

const loaders = new Map<string, () => Promise<{ default: ToolDef<never, never, never> }>>();
for (const [path, load] of Object.entries(modules)) {
  const id = path.split("/").pop()!.replace(/\.ts$/, "");
  loaders.set(id, load);
}

export const isBuilt = (id: string) => loaders.has(id);
export const builtIds = () => [...loaders.keys()];

export async function loadTool(id: string): Promise<ToolDef<unknown, unknown, Record<string, unknown>> | null> {
  const load = loaders.get(id);
  return load ? ((await load()).default as never) : null;
}
