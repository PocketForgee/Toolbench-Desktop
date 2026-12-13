import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { parseList } from "../_lib/num";
import { stats } from "../utilities/average-calculator";

type Opt = { list: string };

/** Quantile by linear interpolation between closest ranks (Excel PERCENTILE.INC, NumPy default). */
export function quantile(sorted: number[], p: number): number {
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h);
  return sorted[lo]! + (h - lo) * ((sorted[Math.min(lo + 1, sorted.length - 1)] ?? sorted[lo]!) - sorted[lo]!);
}

const def = calc<Opt>({
  id: "statistics-calculator",
  name: "Statistics Calculator",
  category: "Data",
  keywords: [
    "descriptive statistics",
    "statistics calculator",
    "quartiles",
    "variance",
    "skewness",
    "summary statistics",
  ],
  about:
    "Descriptive statistics for a list of numbers: count, mean, median, mode, range, quartiles and IQR, variance and standard deviation (sample and population), standard error, skewness, and outliers by the 1.5 × IQR rule.",
  options: {
    defaults: { list: "12, 15, 15, 18, 22, 30, 41, 9" },
    fields: [
      { key: "list", label: "Numbers", type: "text", multiline: true, placeholder: "Commas, spaces or one per line" },
    ],
  },
  async run(_, { list }) {
    const xs = parseList(list, 2);
    if (xs.length > 1_000_000) throw new ToolError("Enter up to 1,000,000 numbers.");
    const s = stats(xs);
    const n = s.n;
    const pvar = xs.reduce((a, x) => a + (x - s.mean) ** 2, 0) / n;
    const q1 = quantile(s.sorted, 0.25);
    const q3 = quantile(s.sorted, 0.75);
    const iqr = q3 - q1;
    const out = xs.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr);
    const skew =
      s.sd > 0 && n > 2 ? (n / ((n - 1) * (n - 2))) * xs.reduce((a, x) => a + ((x - s.mean) / s.sd) ** 3, 0) : 0;
    return {
      primary: { label: "mean", value: fmtSig(s.mean) },
      rows: [
        ["Count", String(n)],
        ["Sum", fmtSig(s.sum)],
        ["Median", fmtSig(s.median)],
        [
          "Mode",
          s.modes.length
            ? s.modes
                .slice(0, 5)
                .map((m) => fmtSig(m))
                .join(", ")
            : "none",
        ],
        ["Minimum", fmtSig(s.min)],
        ["Maximum", fmtSig(s.max)],
        ["Range", fmtSig(s.max - s.min)],
        ["First quartile (Q1)", fmtSig(q1)],
        ["Third quartile (Q3)", fmtSig(q3)],
        ["Interquartile range", fmtSig(iqr)],
        ["Variance (sample)", fmtSig(s.sd ** 2)],
        ["Variance (population)", fmtSig(pvar)],
        ["Standard deviation (sample)", fmtSig(s.sd)],
        ["Standard deviation (population)", fmtSig(Math.sqrt(pvar))],
        ["Standard error of the mean", fmtSig(s.sd / Math.sqrt(n))],
        ["Skewness", fmtSig(skew, 4)],
        [
          "Outliers (1.5 × IQR)",
          out.length
            ? out
                .slice(0, 10)
                .map((x) => fmtSig(x))
                .join(", ")
            : "none",
        ],
      ],
      note: "Quartiles interpolate between ranks, as Excel's QUARTILE.INC does.",
    };
  },
  examples: [
    {
      name: "eight values",
      input: null,
      expect: (o) =>
        o.primary.value === "20.25" &&
        row(o, "Median") === "16.5" &&
        row(o, "First quartile (Q1)") === "14.25" &&
        row(o, "Third quartile (Q3)") === "24" &&
        row(o, "Variance (population)") === "97.9375" &&
        row(o, "Outliers (1.5 × IQR)") === "41",
    },
    {
      name: "edge: an outlier",
      input: null,
      opts: { list: "1 2 3 4 100" },
      expect: (o) => row(o, "Outliers (1.5 × IQR)") === "100" && row(o, "Skewness") === "2.232",
    },
    { name: "invalid: one number", input: null, opts: { list: "5" }, error: "at least 2" },
  ],
});
export default def;
