import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { parseList } from "../_lib/num";

type Opt = { list: string };

export function stats(xs: number[]) {
  const n = xs.length;
  const sorted = [...xs].sort((p, q) => p - q);
  const sum = xs.reduce((s, x) => s + x, 0);
  const mean = sum / n;
  const median = n % 2 ? sorted[(n - 1) / 2]! : (sorted[n / 2 - 1]! + sorted[n / 2]!) / 2;
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  const top = Math.max(...counts.values());
  const modes = top > 1 ? [...counts].filter(([, c]) => c === top).map(([v]) => v) : [];
  const variance = n > 1 ? xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1) : 0;
  return { n, sum, mean, median, modes, min: sorted[0]!, max: sorted[n - 1]!, sd: Math.sqrt(variance), sorted };
}

const def = calc<Opt>({
  id: "average-calculator",
  name: "Average Calculator",
  category: "Utilities",
  keywords: ["average", "mean", "median", "mode", "range", "standard deviation"],
  about: "Mean, median, mode, range and standard deviation of a list of numbers.",
  options: {
    defaults: { list: "12, 15, 15, 18, 22, 30" },
    fields: [
      {
        key: "list",
        label: "Numbers",
        type: "text",
        multiline: true,
        placeholder: "12, 15, 18 (commas, spaces or lines)",
      },
    ],
  },
  async run(_, { list }) {
    const xs = parseList(list);
    if (xs.length > 100_000) throw new ToolError("Enter up to 100,000 numbers.");
    const s = stats(xs);
    const rows: [string, string][] = [
      ["Median", fmtSig(s.median)],
      [
        "Mode",
        s.modes.length
          ? s.modes
              .slice(0, 5)
              .map((m) => fmtSig(m))
              .join(", ")
          : "none (no value repeats)",
      ],
      ["Range", `${fmtSig(s.max - s.min)} (${fmtSig(s.min)} to ${fmtSig(s.max)})`],
      ["Sum", fmtSig(s.sum)],
      ["Count", String(s.n)],
      ["Standard deviation (sample)", fmtSig(s.sd)],
    ];
    if (s.min > 0) {
      const geo = Math.exp(xs.reduce((t, x) => t + Math.log(x), 0) / s.n);
      rows.push(["Geometric mean", fmtSig(geo)], ["Harmonic mean", fmtSig(s.n / xs.reduce((t, x) => t + 1 / x, 0))]);
    }
    return { primary: { label: "mean (average)", value: fmtSig(s.mean) }, rows };
  },
  examples: [
    {
      name: "mean of 12…30 is 18.67",
      input: null,
      expect: (o) => o.primary.value === "18.66666667" && row(o, "Median") === "16.5" && row(o, "Mode") === "15",
    },
    {
      name: "sample standard deviation of 2,4,4,4,5,5,7,9",
      input: null,
      opts: { list: "2 4 4 4 5 5 7 9" },
      expect: (o) => row(o, "Standard deviation (sample)") === "2.138089935",
    },
    {
      name: "edge: one number",
      input: null,
      opts: { list: "−5" },
      expect: (o) => o.primary.value === "−5" && row(o, "Standard deviation (sample)") === "0",
    },
    { name: "invalid: a word in the list", input: null, opts: { list: "4, five" }, error: "isn't a number" },
  ],
});
export default def;
