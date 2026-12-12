import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { mean, numbers, sig, tCdf, tInv, variance } from "../_lib/stats";

type Opt = { mode: string; a: string; b: string; mu: number; tails: string; alpha: number };

// One-sample, two-sample (Welch, which doesn't assume equal spreads, or pooled) and paired t-tests.
// Checks (scipy): one-sample vs 5 → t 3.128, p 0.02038; Welch → t 3.267, df 8.953, p 0.009797; paired → t 2.108, p 0.1027.
const def = calc<Opt>({
  id: "t-test-calculator",
  name: "T-Test Calculator",
  category: "Math",
  keywords: ["t test calculator", "student t test", "welch t test", "paired t test", "p value", "compare two means"],
  about:
    "Test whether a mean differs from a value, or two groups differ, with a one-sample, two-sample (Welch or pooled) or paired t-test: t, degrees of freedom, p-value, confidence interval and effect size.",
  options: {
    defaults: {
      mode: "one",
      a: "5.1 4.9 5.6 5.8 6.0 5.5 5.3",
      b: "18.2 19.9 17.5 20.1 18.8",
      mu: 5,
      tails: "two",
      alpha: 0.05,
    },
    fields: [
      {
        key: "mode",
        label: "Test",
        type: "segmented",
        choices: [
          ["one", "One sample"],
          ["welch", "Two samples"],
          ["pooled", "Two, equal spread"],
          ["paired", "Paired"],
        ],
      },
      { key: "a", label: "Sample A (or before)", type: "text", multiline: true },
      { key: "b", label: "Sample B (or after)", type: "text", multiline: true, when: (o) => o.mode !== "one" },
      {
        key: "mu",
        label: "Compare the mean with",
        type: "number",
        min: -1e12,
        max: 1e12,
        when: (o) => o.mode === "one",
      },
      {
        key: "tails",
        label: "Alternative",
        type: "segmented",
        choices: [
          ["two", "Different"],
          ["greater", "Greater"],
          ["less", "Less"],
        ],
      },
      { key: "alpha", label: "Significance level α", type: "number", min: 0.0001, max: 0.5, step: 0.01 },
    ],
  },
  async run(_, o) {
    const alpha = num(o.alpha, "Significance level", 0.0001, 0.5);
    const a = numbers(o.a, "sample A");
    let diff: number;
    let se: number;
    let df: number;
    let d: number;
    let what: string;
    if (o.mode === "one" || o.mode === "paired") {
      let xs = a;
      let mu = 0;
      if (o.mode === "paired") {
        const b = numbers(o.b, "sample B");
        if (b.length !== a.length)
          throw new ToolError(`A paired test needs the same count in each sample (${a.length} and ${b.length}).`);
        xs = a.map((x, i) => x - b[i]!);
        what = "Mean difference (A − B)";
      } else {
        mu = num(o.mu, "The value to compare with", -1e12, 1e12);
        what = "Sample mean";
      }
      const s = Math.sqrt(variance(xs));
      diff = mean(xs) - mu;
      se = s / Math.sqrt(xs.length);
      df = xs.length - 1;
      d = diff / s;
      if (o.mode === "one") diff += mu;
    } else if (o.mode === "welch" || o.mode === "pooled") {
      const b = numbers(o.b, "sample B");
      const [n1, n2, v1, v2] = [a.length, b.length, variance(a), variance(b)];
      diff = mean(a) - mean(b);
      const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2);
      if (o.mode === "pooled") {
        se = Math.sqrt(sp2 * (1 / n1 + 1 / n2));
        df = n1 + n2 - 2;
      } else {
        se = Math.sqrt(v1 / n1 + v2 / n2);
        df = (v1 / n1 + v2 / n2) ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1));
      }
      d = diff / Math.sqrt(sp2);
      what = "Difference in means (A − B)";
    } else throw new ToolError("Pick a test.");
    const centre = o.mode === "one" ? diff - num(o.mu, "The value to compare with", -1e12, 1e12) : diff;
    if (!(se > 0)) throw new ToolError("The values don't vary, so there is nothing to test.");
    const t = centre / se;
    if (!Number.isFinite(t) || !Number.isFinite(df)) throw new ToolError("The numbers are too large to test.");
    const p = o.tails === "greater" ? 1 - tCdf(t, df) : o.tails === "less" ? tCdf(t, df) : 2 * tCdf(-Math.abs(t), df);
    const crit = tInv(1 - alpha / 2, df);
    const level = sig((1 - alpha) * 100, 4);
    return {
      primary: { label: "p-value", value: sig(Math.min(1, p)) },
      rows: [
        ["t", sig(t)],
        ["Degrees of freedom", sig(df)],
        [what, sig(diff, 6)],
        [`${level}% confidence interval`, `${sig(diff - crit * se, 5)} to ${sig(diff + crit * se, 5)}`],
        ["Effect size (Cohen's d)", Number.isFinite(d) ? sig(d, 3) : "undefined"],
        [
          "Result",
          p < alpha
            ? `Significant at α = ${sig(alpha)}: reject the null hypothesis`
            : `Not significant at α = ${sig(alpha)}`,
        ],
      ],
    };
  },
  examples: [
    {
      name: "one sample",
      input: null,
      expect: (o) =>
        o.primary.value === "0.02038" &&
        row(o, "t") === "3.128" &&
        row(o, "95% confidence interval") === "5.0995 to 5.8148",
    },
    {
      name: "Welch",
      input: null,
      opts: { mode: "welch", a: "20.1 22.3 19.8 21.5 23.0 20.7" },
      expect: (o) =>
        o.primary.value === "0.009797" && row(o, "t") === "3.267" && row(o, "Degrees of freedom") === "8.953",
    },
    {
      name: "paired",
      input: null,
      opts: { mode: "paired", a: "72 75 80 68 77", b: "70 74 76 69 73" },
      expect: (o) => o.primary.value === "0.1027" && row(o, "Result")!.startsWith("Not significant"),
    },
    {
      name: "edge: one-tailed halves p",
      input: null,
      opts: { tails: "greater" },
      expect: (o) => o.primary.value === "0.01019",
    },
    { name: "invalid: no spread", input: null, opts: { a: "4 4 4" }, error: "don't vary" },
  ],
});
export default def;
