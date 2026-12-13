import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { parseList } from "../_lib/num";

type Opt = { list: string; kind: "sample" | "population" };

const def = calc<Opt>({
  id: "standard-deviation-calculator",
  name: "Standard Deviation Calculator",
  category: "Data",
  keywords: [
    "standard deviation",
    "sample standard deviation",
    "population standard deviation",
    "variance calculator",
    "sigma",
  ],
  about:
    "Standard deviation and variance of a list of numbers, for a sample (divide by n − 1) or a whole population (divide by n), with every step shown: each value's distance from the mean and its square.",
  options: {
    defaults: { list: "2, 4, 4, 4, 5, 5, 7, 9", kind: "sample" },
    fields: [
      { key: "list", label: "Numbers", type: "text", multiline: true, placeholder: "Commas, spaces or one per line" },
      {
        key: "kind",
        label: "The numbers are",
        type: "segmented",
        choices: [
          ["sample", "A sample (n − 1)"],
          ["population", "The whole population (n)"],
        ],
      },
    ],
  },
  async run(_, o) {
    const xs = parseList(o.list, 2);
    if (xs.length > 1_000_000) throw new ToolError("Enter up to 1,000,000 numbers.");
    const n = xs.length;
    const mean = xs.reduce((a, b) => a + b, 0) / n;
    const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0);
    const pop = o.kind === "population";
    const variance = ss / (pop ? n : n - 1);
    return {
      primary: {
        label: `${pop ? "population" : "sample"} standard deviation (${pop ? "σ" : "s"})`,
        value: fmtSig(Math.sqrt(variance)),
      },
      rows: [
        ["Variance", fmtSig(variance)],
        ["Mean", fmtSig(mean)],
        ["Count (n)", String(n)],
        ["Sum of squared distances", fmtSig(ss)],
        [
          pop ? "Sample standard deviation" : "Population standard deviation",
          fmtSig(Math.sqrt(ss / (pop ? n - 1 : n))),
        ],
      ],
      table:
        n <= 500
          ? {
              caption: "Each value",
              head: ["Value", "x − mean", "(x − mean)²"],
              rows: xs.map((x) => [fmtSig(x), fmtSig(x - mean), fmtSig((x - mean) ** 2)]),
            }
          : undefined,
      note: `${pop ? "σ" : "s"} = √(Σ(x − mean)² ÷ ${pop ? "n" : "(n − 1)"})`,
    };
  },
  examples: [
    {
      name: "sample",
      input: null,
      expect: (o) => o.primary.value === "2.138089935" && row(o, "Population standard deviation") === "2",
    },
    {
      name: "edge: population",
      input: null,
      opts: { kind: "population" },
      expect: (o) => o.primary.value === "2" && row(o, "Variance") === "4" && o.table!.rows.length === 8,
    },
    { name: "invalid: text", input: null, opts: { list: "1, two" }, error: "isn't a number" },
  ],
});
export default def;
