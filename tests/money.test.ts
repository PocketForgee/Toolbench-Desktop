// Phase 4 gate: 1,000 random inputs across the money tools. Every figure they show has at most 2 decimals
// (decimal.js, half up, at display) and never NaN, Infinity or exponent notation; bad input fails as a ToolError.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { byId } from "../src/core/catalog";
import { ToolError, type OptionField, type RunContext, type ToolDef } from "../src/core/types";

type Def = ToolDef<null, unknown, Record<string, unknown>>;
const mods = import.meta.glob<{ default: Def }>("../src/tools/finance/*.ts", { eager: true });
const money = Object.values(mods)
  .map((m) => m.default)
  .filter((d) => d.template === "calculator");
const ctx: RunContext = {
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new Error("no engine")),
};

/** A random value in the field's own range, the way a person could enter it (number fields up to 2 decimals). */
function field(f: OptionField): fc.Arbitrary<unknown> {
  switch (f.type) {
    case "number": {
      const lo = f.min ?? 0;
      const hi = Math.min(f.max ?? 1e8, 1e8);
      return fc
        .integer({ min: Math.round(lo * 100), max: Math.round(hi * 100) })
        .map((c) => (f.step && f.step >= 1 ? Math.round(c / 100) : c / 100));
    }
    case "segmented":
    case "select":
      return fc.constantFrom(...f.choices.map((c) => c[0]));
    case "toggle":
      return fc.boolean();
    default:
      return fc.constant(undefined);
  }
}

const RUNS = Math.ceil(1000 / money.length);
// Rates may show more places (an effective annual rate to 4); money never does.
const BAD = /NaN|Infinity|\de[+-]?\d|\d\.\d{3,}(?!\d*%)/;

describe("money tools: 1,000 random inputs", () => {
  it("covers the finance calculators", () => expect(money.length).toBeGreaterThan(40));

  it.each(money.map((d) => [d.id, d] as const))(
    "%s keeps to 2 decimals",
    async (_, def) => {
      expect(def.region ?? null).toBe(byId.get(def.id)!.region ?? null);
      const fields = def.options!.fields;
      const opts = fc.record(Object.fromEntries(fields.map((f) => [f.key, field(f)])));
      await fc.assert(
        fc.asyncProperty(opts, async (o) => {
          const merged = {
            ...def.options!.defaults,
            ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)),
          };
          let out: unknown;
          try {
            out = await def.run(null, merged, ctx);
          } catch (e) {
            if (e instanceof ToolError) return;
            throw e;
          }
          const r = out as { primary: { value: string }; rows?: [string, string][]; table?: { rows: string[][] } };
          const shown = [r.primary.value, ...(r.rows ?? []).map((x) => x[1]), ...(r.table?.rows.flat() ?? [])];
          for (const s of shown) expect(s, `${JSON.stringify(merged)} → ${s}`).not.toMatch(BAD);
        }),
        { numRuns: RUNS },
      );
    },
    60_000,
  );
});
