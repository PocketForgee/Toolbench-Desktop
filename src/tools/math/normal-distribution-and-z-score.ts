import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { normCdf, normInv, sig } from "../_lib/stats";

type Opt = { mode: string; mean: number; sd: number; x: number; x2: number; p: number };

// Checks (scipy): mean 70, sd 10: P(X ≤ 85) 0.9331928; P(60 ≤ X ≤ 85) 0.7745375; the 90th percentile is 82.8155.
const def = calc<Opt>({
  id: "normal-distribution-and-z-score",
  name: "Normal Distribution & Z-Score",
  category: "Math",
  keywords: [
    "z score calculator",
    "normal distribution",
    "bell curve probability",
    "percentile from z",
    "standard score",
    "normal cdf",
  ],
  about:
    "For a normal distribution with your mean and standard deviation: the z-score of a value and the chance of being below or above it, the chance of falling between two values, or the value at a given percentile.",
  options: {
    defaults: { mode: "below", mean: 70, sd: 10, x: 85, x2: 60, p: 90 },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["below", "From a value"],
          ["between", "Between two values"],
          ["inv", "Value at a percentile"],
        ],
      },
      { key: "mean", label: "Mean μ", type: "number", min: -1e12, max: 1e12 },
      { key: "sd", label: "Standard deviation σ", type: "number", min: 0, max: 1e12 },
      { key: "x", label: "Value x", type: "number", min: -1e12, max: 1e12, when: (o) => o.mode !== "inv" },
      { key: "x2", label: "Second value", type: "number", min: -1e12, max: 1e12, when: (o) => o.mode === "between" },
      {
        key: "p",
        label: "Percentile",
        type: "number",
        min: 0,
        max: 100,
        step: 0.1,
        unit: "%",
        when: (o) => o.mode === "inv",
      },
    ],
  },
  async run(_, o) {
    const mu = num(o.mean, "Mean", -1e12, 1e12);
    const sd = num(o.sd, "Standard deviation", 0, 1e12);
    if (sd === 0) throw new ToolError("The standard deviation must be more than 0.");
    const pct = (x: number) => `${sig(x * 100, 6)}%`;
    if (o.mode === "inv") {
      const p = num(o.p, "Percentile", 0, 100);
      if (p <= 0 || p >= 100) throw new ToolError("The percentile must be between 0 and 100 (not equal).");
      const z = normInv(p / 100);
      return {
        primary: { label: `value at the ${sig(p, 6)}th percentile`, value: sig(mu + z * sd, 6) },
        rows: [["z", sig(z, 6)]],
      };
    }
    const x = num(o.x, "Value", -1e12, 1e12);
    const z = (x - mu) / sd;
    if (o.mode === "between") {
      const x2 = num(o.x2, "Second value", -1e12, 1e12);
      const [lo, hi] = x < x2 ? [x, x2] : [x2, x];
      const p = normCdf((hi - mu) / sd) - normCdf((lo - mu) / sd);
      return {
        primary: { label: `P(${sig(lo, 8)} ≤ X ≤ ${sig(hi, 8)})`, value: sig(p, 7) },
        rows: [
          ["As a percentage", pct(p)],
          ["z of each", `${sig((lo - mu) / sd, 6)} and ${sig((hi - mu) / sd, 6)}`],
        ],
      };
    }
    if (o.mode !== "below") throw new ToolError("Pick what to find.");
    const below = normCdf(z);
    return {
      primary: { label: "z-score", value: sig(z, 6) },
      rows: [
        [`P(X ≤ ${sig(x, 8)})`, sig(below, 7)],
        [`P(X ≥ ${sig(x, 8)})`, sig(1 - below, 7)],
        ["Percentile", pct(below)],
        ["Two-tailed p (|Z| ≥ |z|)", sig(2 * normCdf(-Math.abs(z)), 7)],
      ],
    };
  },
  examples: [
    {
      name: "a test score",
      input: null,
      expect: (o) =>
        o.primary.value === "1.5" && row(o, "P(X ≤ 85)") === "0.9331928" && row(o, "Percentile") === "93.3193%",
    },
    { name: "between", input: null, opts: { mode: "between" }, expect: (o) => o.primary.value === "0.7745375" },
    {
      name: "90th percentile",
      input: null,
      opts: { mode: "inv" },
      expect: (o) => o.primary.value === "82.8155" && row(o, "z") === "1.28155",
    },
    {
      name: "edge: two-tailed 1.96",
      input: null,
      opts: { mean: 0, sd: 1, x: 1.96 },
      expect: (o) => row(o, "Two-tailed p (|Z| ≥ |z|)") === "0.04999579",
    },
    { name: "invalid: zero spread", input: null, opts: { sd: 0 }, error: "more than 0" },
  ],
});
export default def;
