import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { mean, sig, tCdf } from "../_lib/stats";

type Opt = { data: string; at: number };

/** "x y" pairs, one per line (comma, tab, space or semicolon between). */
export function pairs(text: unknown): [number[], number[]] {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [i, line] of String(text ?? "")
    .split("\n")
    .entries()) {
    const parts = line
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean);
    if (!parts.length) continue;
    const [x, y] = parts.map((p) => Number(p.replace("−", "-")));
    if (parts.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y))
      throw new ToolError(`Line ${i + 1} needs two numbers, x and y.`);
    xs.push(x!);
    ys.push(y!);
  }
  if (xs.length < 3) throw new ToolError("Give at least 3 points, one x y pair per line.");
  if (xs.length > 100_000) throw new ToolError("Up to 100,000 points.");
  return [xs, ys];
}

// Least squares y = a + bx. Checks (scipy linregress): (1,2) (2,4) (3,5) (4,4) (5,5) → slope 0.6, intercept 2.2, r 0.7746, p 0.124.
const def = calc<Opt>({
  id: "linear-regression-and-correlation",
  name: "Linear Regression & Correlation",
  category: "Math",
  keywords: [
    "linear regression",
    "line of best fit",
    "correlation coefficient",
    "pearson r",
    "r squared",
    "least squares",
  ],
  about:
    "Fit the straight line through your x, y data by least squares: the equation, Pearson's r, R², the p-value for the slope, standard errors and a prediction at any x.",
  options: {
    defaults: { data: "1 2\n2 4\n3 5\n4 4\n5 5", at: 6 },
    fields: [
      { key: "data", label: "Pairs: x y, one per line", type: "text", multiline: true },
      { key: "at", label: "Predict y at x =", type: "number", min: -1e12, max: 1e12 },
    ],
  },
  async run(_, o) {
    const [xs, ys] = pairs(o.data);
    const n = xs.length;
    const [mx, my] = [mean(xs), mean(ys)];
    let [sxx, syy, sxy] = [0, 0, 0];
    xs.forEach((x, i) => {
      sxx += (x - mx) ** 2;
      syy += (ys[i]! - my) ** 2;
      sxy += (x - mx) * (ys[i]! - my);
    });
    if (!(sxx > 0)) throw new ToolError("All the x values are the same, so no line can be fitted.");
    if (![sxx, syy, sxy].every(Number.isFinite)) throw new ToolError("The numbers are too large to fit.");
    const b = sxy / sxx;
    const a = my - b * mx;
    const r = syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
    const sse = Math.max(0, syy - b * sxy);
    const s = Math.sqrt(sse / (n - 2));
    const seB = s / Math.sqrt(sxx);
    const seA = s * Math.sqrt(1 / n + (mx * mx) / sxx);
    const t = seB > 0 ? b / seB : Infinity;
    const p = Number.isFinite(t) ? 2 * tCdf(-Math.abs(t), n - 2) : 0;
    const at = num(o.at, "x to predict at", -1e12, 1e12);
    const eq = `y = ${sig(b, 6)}x ${a < 0 ? "−" : "+"} ${sig(Math.abs(a), 6)}`;
    const strength = Number.isNaN(r)
      ? ""
      : Math.abs(r) >= 0.7
        ? "strong"
        : Math.abs(r) >= 0.4
          ? "moderate"
          : Math.abs(r) >= 0.2
            ? "weak"
            : "very weak or none";
    return {
      primary: { label: "line of best fit", value: eq },
      rows: [
        ["Slope", sig(b, 6)],
        ["Intercept", sig(a, 6)],
        [
          "Pearson r",
          Number.isNaN(r)
            ? "undefined (y doesn't vary)"
            : `${sig(r, 4)} (${strength}, ${r > 0 ? "positive" : r < 0 ? "negative" : "none"})`,
        ],
        ["R²", Number.isNaN(r) ? "undefined" : sig(r * r, 4)],
        ["p-value (slope ≠ 0)", sig(p, 4)],
        ["Standard error of slope", sig(seB, 4)],
        ["Standard error of intercept", sig(seA, 4)],
        [`Predicted y at x = ${sig(at, 8)}`, sig(a + b * at, 6)],
        ["Points", n.toLocaleString("en-US")],
      ],
      note: "Correlation is not causation; a curve can hide behind a low r.",
    };
  },
  examples: [
    {
      name: "five points",
      input: null,
      expect: (o) =>
        o.primary.value === "y = 0.6x + 2.2" &&
        row(o, "Pearson r") === "0.7746 (strong, positive)" &&
        row(o, "R²") === "0.6" &&
        row(o, "p-value (slope ≠ 0)") === "0.124" &&
        row(o, "Predicted y at x = 6") === "5.8",
    },
    {
      name: "perfect negative line",
      input: null,
      opts: { data: "0 10\n1 8\n2 6\n3 4" },
      expect: (o) =>
        o.primary.value === "y = −2x + 10" &&
        row(o, "Pearson r")!.startsWith("−1 ") &&
        row(o, "p-value (slope ≠ 0)") === "0",
    },
    {
      name: "commas and tabs",
      input: null,
      opts: { data: "1,1\n2\t3\n3; 2" },
      expect: (o) => row(o, "Slope") === "0.5",
    },
    {
      name: "edge: flat y",
      input: null,
      opts: { data: "1 5\n2 5\n3 5" },
      expect: (o) => o.primary.value === "y = 0x + 5" && row(o, "R²") === "undefined",
    },
    { name: "invalid: one column", input: null, opts: { data: "1\n2\n3" }, error: "two numbers" },
  ],
});
export default def;
