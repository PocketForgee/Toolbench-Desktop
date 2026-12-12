// Boilerplate for calculator tools: options in, one headline figure plus rows out.
import type { CalcResult, Platform, ToolDef } from "../../core/types";

type Def<Opt> = Omit<ToolDef<null, CalcResult, Opt>, "template" | "io" | "platforms"> & { platforms?: Platform[] };

export const calc = <Opt>(d: Def<Opt>): ToolDef<null, CalcResult, Opt> => ({
  template: "calculator",
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  ...d,
});

/** A result row's value by its label, for examples and tests. */
export const row = (o: CalcResult, label: string) => o.rows?.find(([l]) => l === label)?.[1];
