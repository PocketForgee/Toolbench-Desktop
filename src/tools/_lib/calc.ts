// Boilerplate for calculator tools: options in, one headline figure plus rows out.
import { ToolError, type CalcResult, type Platform, type ToolDef } from "../../core/types";

type Def<Opt> = Omit<ToolDef<null, CalcResult, Opt>, "template" | "io" | "platforms"> & { platforms?: Platform[] };

export const calc = <Opt>(d: Def<Opt>): ToolDef<null, CalcResult, Opt> => ({
  template: "calculator",
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  ...d,
});

/** A result row's value by its label, for examples and tests. */
export const row = (o: CalcResult, label: string) => o.rows?.find(([l]) => l === label)?.[1];

/** A number option inside [lo, hi], or a ToolError naming the field. */
export function num(v: unknown, what: string, lo: number, hi: number) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi)
    throw new ToolError(`${what} must be from ${lo.toLocaleString("en-US")} to ${hi.toLocaleString("en-US")}.`);
  return v;
}

/** Round up to whole units for buying (2.0000001 boxes is 2, not 3). */
export const buy = (x: number) => Math.ceil(x - 1e-9) || 0;
