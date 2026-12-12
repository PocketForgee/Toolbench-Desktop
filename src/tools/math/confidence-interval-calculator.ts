import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { mean, normInv, numbers, sig, tInv, variance } from "../_lib/stats";

type Opt = { mode: string; level: number; data: string; m: number; s: number; n: number; x: number; trials: number };

// Mean: x̄ ± t·s/√n (t with n − 1 df). Proportion: Wilson score interval (sound even near 0 or 1), Wald shown too.
// Checks: 5.1 4.9 5.6 5.8 6.0 5.5 5.3 at 95% → 5.0995 to 5.8148 (scipy); 45 of 100 → Wilson 0.3561 to 0.5476.
const def = calc<Opt>({
  id: "confidence-interval-calculator",
  name: "Confidence Interval Calculator",
  category: "Math",
  keywords: [
    "confidence interval",
    "margin of error",
    "95% confidence",
    "interval for the mean",
    "proportion confidence interval",
    "wilson interval",
  ],
  about:
    "A confidence interval for a mean (from your data or from its mean, standard deviation and size) or for a proportion (Wilson score), with the margin of error and critical value.",
  options: {
    defaults: { mode: "data", level: 95, data: "5.1 4.9 5.6 5.8 6.0 5.5 5.3", m: 50, s: 8, n: 40, x: 45, trials: 100 },
    fields: [
      {
        key: "mode",
        label: "For",
        type: "segmented",
        choices: [
          ["data", "Mean, from data"],
          ["summary", "Mean, from summary"],
          ["prop", "A proportion"],
        ],
      },
      { key: "level", label: "Confidence", type: "number", min: 50, max: 99.99, step: 1, unit: "%" },
      { key: "data", label: "Data", type: "text", multiline: true, when: (o) => o.mode === "data" },
      { key: "m", label: "Sample mean", type: "number", min: -1e12, max: 1e12, when: (o) => o.mode === "summary" },
      {
        key: "s",
        label: "Sample standard deviation",
        type: "number",
        min: 0,
        max: 1e12,
        when: (o) => o.mode === "summary",
      },
      { key: "n", label: "Sample size", type: "number", min: 2, max: 1e9, step: 1, when: (o) => o.mode === "summary" },
      { key: "x", label: "Successes", type: "number", min: 0, max: 1e9, step: 1, when: (o) => o.mode === "prop" },
      {
        key: "trials",
        label: "Sample size",
        type: "number",
        min: 1,
        max: 1e9,
        step: 1,
        when: (o) => o.mode === "prop",
      },
    ],
  },
  async run(_, o) {
    const level = num(o.level, "Confidence", 50, 99.99);
    const a = 1 - level / 100;
    if (o.mode === "prop") {
      const n = num(o.trials, "Sample size", 1, 1e9);
      const x = num(o.x, "Successes", 0, 1e9);
      if (!Number.isInteger(n) || !Number.isInteger(x) || x > n)
        throw new ToolError("Successes must be a whole number no bigger than the sample size.");
      const z = normInv(1 - a / 2);
      const p = x / n;
      const c = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
      const h = (z / (1 + (z * z) / n)) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
      const w = z * Math.sqrt((p * (1 - p)) / n);
      // Wilson is exactly 0 (or 1) at x = 0 (or n); rounding leaves ~1e-17
      const [lo, hi] = [x === 0 ? 0 : c - h, x === n ? 1 : c + h];
      return {
        primary: { label: `${sig(level, 4)}% interval`, value: `${sig(lo, 4)} to ${sig(hi, 4)}` },
        rows: [
          ["Sample proportion", sig(p, 6)],
          ["As percentages", `${sig(lo * 100, 4)}% to ${sig(hi * 100, 4)}%`],
          ["Wald (textbook) interval", `${sig(Math.max(0, p - w), 4)} to ${sig(Math.min(1, p + w), 4)}`],
          ["Critical z", sig(z, 5)],
        ],
      };
    }
    let m: number;
    let s: number;
    let n: number;
    if (o.mode === "data") {
      const xs = numbers(o.data);
      [m, s, n] = [mean(xs), Math.sqrt(variance(xs)), xs.length];
    } else if (o.mode === "summary") {
      m = num(o.m, "Sample mean", -1e12, 1e12);
      s = num(o.s, "Standard deviation", 0, 1e12);
      n = num(o.n, "Sample size", 2, 1e9);
      if (!Number.isInteger(n)) throw new ToolError("The sample size must be a whole number.");
    } else throw new ToolError("Pick what the interval is for.");
    const t = tInv(1 - a / 2, n - 1);
    const moe = (t * s) / Math.sqrt(n);
    return {
      primary: { label: `${sig(level, 4)}% interval for the mean`, value: `${sig(m - moe, 5)} to ${sig(m + moe, 5)}` },
      rows: [
        ["Mean", sig(m, 6)],
        ["Margin of error", `± ${sig(moe, 5)}`],
        ["Standard deviation", sig(s, 6)],
        ["Critical t", `${sig(t, 5)} (${n - 1} df)`],
      ],
    };
  },
  examples: [
    {
      name: "from data",
      input: null,
      expect: (o) => o.primary.value === "5.0995 to 5.8148" && row(o, "Critical t") === "2.4469 (6 df)",
    },
    {
      name: "a proportion",
      input: null,
      opts: { mode: "prop" },
      expect: (o) =>
        o.primary.value === "0.3561 to 0.5476" && row(o, "Wald (textbook) interval") === "0.3525 to 0.5475",
    },
    {
      name: "from a summary",
      input: null,
      opts: { mode: "summary" },
      expect: (o) => o.primary.value === "47.441 to 52.559",
    },
    {
      name: "edge: none succeed",
      input: null,
      opts: { mode: "prop", x: 0, trials: 20 },
      expect: (o) => o.primary.value === "0 to 0.1611",
    },
    { name: "invalid: one number", input: null, opts: { data: "5" }, error: "at least 2" },
  ],
});
export default def;
