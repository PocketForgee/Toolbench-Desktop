// Phase 4 rule: every health result names its formula and says it is an estimate, not medical advice.
import { expect, it } from "vitest";
import type { CalcResult, RunContext, ToolDef } from "../src/core/types";

const mods = import.meta.glob<{ default: ToolDef<null, CalcResult, Record<string, unknown>> }>(
  "../src/tools/health/*.ts",
  { eager: true },
);
const calcs = Object.values(mods)
  .map((m) => m.default)
  .filter((d) => d.template === "calculator");
const ctx = {
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new Error("no")),
} as RunContext;

it.each(calcs.map((d) => [d.id, d] as const))("%s shows its formula and the estimate line", async (_, d) => {
  const out = await d.run(null, d.options!.defaults, ctx);
  expect(out.note).toMatch(/\S.{10,}\. This is an estimate, not medical advice\.$/);
});
