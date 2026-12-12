import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { chi2Cdf, numbers, sig } from "../_lib/stats";

type Opt = { mode: string; observed: string; expected: string; table: string; alpha: number };

// Goodness of fit: Σ (O − E)²/E with k − 1 df; independence: an r × c table, E = row × column ÷ total, (r − 1)(c − 1) df.
// Checks (scipy): 8 9 19 6 8 10 vs a fair die → χ² 10.6, p 0.05991; [[20,30],[30,20]] → χ² 4, p 0.0455.
const def = calc<Opt>({
  id: "chi-square-calculator",
  name: "Chi-Square Calculator",
  category: "Math",
  keywords: [
    "chi square calculator",
    "chi squared test",
    "goodness of fit",
    "contingency table",
    "test of independence",
    "cramer's v",
  ],
  about:
    "Chi-square tests: does a set of counts fit expected proportions (goodness of fit), and are two categories related (independence, from a table of counts)? Gives χ², degrees of freedom, p-value and the expected counts.",
  options: {
    defaults: { mode: "fit", observed: "8 9 19 6 8 10", expected: "", table: "20 30\n30 20", alpha: 0.05 },
    fields: [
      {
        key: "mode",
        label: "Test",
        type: "segmented",
        choices: [
          ["fit", "Goodness of fit"],
          ["ind", "Independence (table)"],
        ],
      },
      { key: "observed", label: "Observed counts", type: "text", when: (o) => o.mode === "fit" },
      {
        key: "expected",
        label: "Expected counts or proportions (blank for equal)",
        type: "text",
        when: (o) => o.mode === "fit",
      },
      {
        key: "table",
        label: "Table of counts, one row per line",
        type: "text",
        multiline: true,
        when: (o) => o.mode === "ind",
      },
      { key: "alpha", label: "Significance level α", type: "number", min: 0.0001, max: 0.5, step: 0.01 },
    ],
  },
  async run(_, o) {
    const alpha = num(o.alpha, "Significance level", 0.0001, 0.5);
    const count = (x: number) => {
      if (x < 0) throw new ToolError("Counts can't be negative.");
      return x;
    };
    let chi = 0;
    let df: number;
    let small: number;
    let extra: [string, string][] = [];
    let table;
    if (o.mode === "fit") {
      const obs = numbers(o.observed, "observed counts", 2, 1000).map(count);
      const total = obs.reduce((s, x) => s + x, 0);
      if (!(total > 0)) throw new ToolError("The observed counts add up to 0.");
      const given = String(o.expected ?? "").trim()
        ? numbers(o.expected, "expected values", 2, 1000).map(count)
        : obs.map(() => 1);
      if (given.length !== obs.length)
        throw new ToolError(`Give one expected value per observed count (${obs.length}).`);
      const gsum = given.reduce((s, x) => s + x, 0);
      if (given.some((x) => x === 0)) throw new ToolError("An expected value is 0: every category must be possible.");
      const exp = given.map((g) => (g / gsum) * total);
      obs.forEach((x, i) => (chi += (x - exp[i]!) ** 2 / exp[i]!));
      small = exp.filter((e) => e < 5).length;
      df = obs.length - 1;
      table = {
        caption: "Each category",
        head: ["Category", "Observed", "Expected", "(O − E)²/E"],
        rows: obs.map((x, i) => [String(i + 1), sig(x, 6), sig(exp[i]!, 5), sig((x - exp[i]!) ** 2 / exp[i]!, 4)]),
      };
    } else if (o.mode === "ind") {
      const rows = String(o.table ?? "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l, i) => numbers(l, `row ${i + 1}`, 2, 50).map(count));
      if (rows.length < 2 || rows.length > 50) throw new ToolError("Give 2 to 50 rows, one per line.");
      const c = rows[0]!.length;
      if (rows.some((r) => r.length !== c)) throw new ToolError("Every row needs the same number of counts.");
      const rs = rows.map((r) => r.reduce((s, x) => s + x, 0));
      const cs = rows[0]!.map((_, j) => rows.reduce((s, r) => s + r[j]!, 0));
      const n = rs.reduce((s, x) => s + x, 0);
      if (rs.some((x) => x === 0) || cs.some((x) => x === 0))
        throw new ToolError("A whole row or column is 0: remove it.");
      const exp = rows.map((r, i) => r.map((_, j) => (rs[i]! * cs[j]!) / n));
      rows.forEach((r, i) => r.forEach((x, j) => (chi += (x - exp[i]![j]!) ** 2 / exp[i]![j]!)));
      small = exp.flat().filter((e) => e < 5).length;
      df = (rows.length - 1) * (c - 1);
      extra = [["Cramér's V", sig(Math.sqrt(chi / (n * Math.min(rows.length - 1, c - 1))), 4)]];
      table = {
        caption: "Expected counts",
        head: ["", ...cs.map((_, j) => `Column ${j + 1}`)],
        rows: exp.map((r, i) => [`Row ${i + 1}`, ...r.map((e) => sig(e, 5))]),
      };
    } else throw new ToolError("Pick a test.");
    if (!Number.isFinite(chi)) throw new ToolError("The counts are too large to test.");
    const p = 1 - chi2Cdf(chi, df);
    return {
      primary: { label: "p-value", value: sig(Math.max(0, p)) },
      rows: [
        ["χ²", sig(chi, 6)],
        ["Degrees of freedom", String(df)],
        ...extra,
        [
          "Result",
          p < alpha
            ? `Significant at α = ${sig(alpha)}: reject the null hypothesis`
            : `Not significant at α = ${sig(alpha)}`,
        ],
      ],
      table,
      note: small
        ? `${small} expected count${small > 1 ? "s are" : " is"} under 5, so the test may be unreliable.`
        : undefined,
    };
  },
  examples: [
    {
      name: "is the die fair",
      input: null,
      expect: (o) => o.primary.value === "0.05991" && row(o, "χ²") === "10.6" && row(o, "Degrees of freedom") === "5",
    },
    {
      name: "2 × 2 table",
      input: null,
      opts: { mode: "ind" },
      expect: (o) => o.primary.value === "0.0455" && row(o, "χ²") === "4" && row(o, "Cramér's V") === "0.2",
    },
    {
      name: "2 × 3 table",
      input: null,
      opts: { mode: "ind", table: "10 20 30\n20 25 15" },
      expect: (o) => o.primary.value === "0.01174" && row(o, "χ²") === "8.88889",
    },
    {
      name: "edge: expected proportions",
      input: null,
      opts: { observed: "50 30 20", expected: "0.5 0.3 0.2" },
      expect: (o) => o.primary.value === "1" && row(o, "χ²") === "0",
    },
    { name: "invalid: ragged table", input: null, opts: { mode: "ind", table: "1 2\n3 4 5" }, error: "same number" },
  ],
});
export default def;
