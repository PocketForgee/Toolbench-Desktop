// @vitest-environment happy-dom
// Every Send to pair (PHASE-10 step 2), listed by the app's own consumersOf: each receiving tool's screen must read
// the handed-over value, and every output kind that has takers must offer some.
import { describe, expect, it } from "vitest";
import { byId } from "../src/core/catalog";
import { TAKES_HANDOFF, consumersOf } from "../src/core/pipeline";
import type { ToolDef } from "../src/core/types";

const mods = import.meta.glob<{ default: ToolDef<unknown, unknown, Record<string, unknown>> }>(
  ["../src/tools/*/*.ts", "!../src/tools/_lib/**"],
  { eager: true },
);
const defs = new Map(Object.values(mods).map((m) => [m.default.id, m.default]));

describe("send to", () => {
  it("offers only tools whose screen reads the handoff", async () => {
    const bad: string[] = [];
    let pairs = 0;
    for (const from of defs.values()) {
      if (from.io.out === "none" || !byId.get(from.id)?.platforms.includes("android")) continue;
      for (const to of await consumersOf(from.io.out, from.id)) {
        pairs++;
        const t = defs.get(to)!;
        if (!TAKES_HANDOFF.has(t.template)) bad.push(`${from.id} → ${to} (${t.template})`);
        if (to === from.id) bad.push(`${from.id} offers itself`);
      }
    }
    expect(pairs).toBeGreaterThan(1000);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("text, images and PDFs all have somewhere to go", async () => {
    for (const io of ["text", "image[]", "pdf", "csv", "json"] as const)
      expect((await consumersOf(io, "")).length, io).toBeGreaterThan(3);
  });
});
