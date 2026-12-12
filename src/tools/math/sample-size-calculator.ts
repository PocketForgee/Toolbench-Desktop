import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { normInv, sig } from "../_lib/stats";

type Opt = { mode: string; level: number; moe: number; p: number; sd: number; pop: number };

// Proportion: n = z²·p(1 − p)/E²; mean: n = (z·σ/E)²; with a known population N, n/(1 + (n − 1)/N). Always rounded up.
// Checks: 95%, ±5%, p 0.5 → 384.1 → 385; from a population of 1,000 → 278; σ 15, ±2 → 216.08 → 217.
const def = calc<Opt>({
  id: "sample-size-calculator",
  name: "Sample Size Calculator",
  category: "Math",
  keywords: [
    "sample size calculator",
    "survey sample size",
    "how many people to survey",
    "margin of error sample",
    "statistical sample",
    "finite population correction",
  ],
  about:
    "How many responses you need for a survey or study to reach a margin of error at a confidence level, for a percentage or for an average, with an optional correction for a small population.",
  options: {
    defaults: { mode: "prop", level: 95, moe: 5, p: 50, sd: 15, pop: 0 },
    fields: [
      {
        key: "mode",
        label: "Estimating",
        type: "segmented",
        choices: [
          ["prop", "A percentage"],
          ["mean", "An average"],
        ],
      },
      { key: "level", label: "Confidence", type: "number", min: 50, max: 99.99, step: 1, unit: "%" },
      { key: "moe", label: "Margin of error (±)", type: "number", min: 0.01, max: 1e9, step: 0.5 },
      {
        key: "p",
        label: "Expected percentage (50 if unsure)",
        type: "number",
        min: 0.1,
        max: 99.9,
        step: 1,
        unit: "%",
        when: (o) => o.mode === "prop",
      },
      {
        key: "sd",
        label: "Standard deviation (a guess is fine)",
        type: "number",
        min: 0,
        max: 1e12,
        when: (o) => o.mode === "mean",
      },
      { key: "pop", label: "Population size (0 if large or unknown)", type: "number", min: 0, max: 1e12, step: 1 },
    ],
  },
  async run(_, o) {
    const level = num(o.level, "Confidence", 50, 99.99);
    const z = normInv(1 - (1 - level / 100) / 2);
    const E = num(o.moe, "Margin of error", 0.01, 1e9);
    let n0: number;
    if (o.mode === "prop") {
      if (E >= 100) throw new ToolError("For a percentage the margin of error must be under 100 (points).");
      const p = num(o.p, "Expected percentage", 0.1, 99.9) / 100;
      n0 = (z * z * p * (1 - p)) / (E / 100) ** 2;
    } else if (o.mode === "mean") {
      const sd = num(o.sd, "Standard deviation", 0, 1e12);
      if (sd === 0) throw new ToolError("The standard deviation must be more than 0.");
      n0 = ((z * sd) / E) ** 2;
    } else throw new ToolError("Pick what you are estimating.");
    const N = num(o.pop, "Population", 0, 1e12);
    const n = N > 0 ? n0 / (1 + (n0 - 1) / N) : n0;
    return {
      primary: { label: "sample size", value: Math.ceil(n - 1e-9).toLocaleString("en-US") },
      rows: [
        ["Before rounding up", sig(n, 6)],
        ...(N > 0
          ? ([["Without the population correction", Math.ceil(n0 - 1e-9).toLocaleString("en-US")]] as [
              string,
              string,
            ][])
          : []),
        ["Critical z", sig(z, 5)],
      ],
      note: "That many complete responses: invite more if not everyone will answer.",
    };
  },
  examples: [
    {
      name: "classic survey",
      input: null,
      expect: (o) => o.primary.value === "385" && row(o, "Before rounding up") === "384.146",
    },
    {
      name: "small population",
      input: null,
      opts: { pop: 1000 },
      expect: (o) => o.primary.value === "278" && row(o, "Without the population correction") === "385",
    },
    { name: "an average", input: null, opts: { mode: "mean", moe: 2 }, expect: (o) => o.primary.value === "217" },
    { name: "edge: 99% and ±3%", input: null, opts: { level: 99, moe: 3 }, expect: (o) => o.primary.value === "1,844" },
    { name: "invalid: margin of 100", input: null, opts: { moe: 100 }, error: "under 100" },
  ],
});
export default def;
