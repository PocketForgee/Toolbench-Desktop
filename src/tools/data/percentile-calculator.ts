import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { parseList } from "../_lib/num";
import { quantile } from "./statistics-calculator";

type Opt = { list: string; mode: "value" | "rank"; p: number; x: number };

const def = calc<Opt>({
  id: "percentile-calculator",
  name: "Percentile Calculator",
  category: "Data",
  keywords: ["percentile", "percentile rank", "90th percentile", "quartile", "p95", "what percentile"],
  about:
    "Find the value at a percentile of a list (like the 90th), or the percentile rank of a value (what share of the list is below it). Uses the same method as Excel's PERCENTILE.INC.",
  options: {
    defaults: { list: "55, 61, 67, 70, 72, 75, 78, 81, 84, 90, 95", mode: "value", p: 90, x: 78 },
    fields: [
      { key: "list", label: "Numbers", type: "text", multiline: true, placeholder: "Commas, spaces or one per line" },
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["value", "Value at a percentile"],
          ["rank", "Percentile of a value"],
        ],
      },
      { key: "p", label: "Percentile", type: "number", min: 0, max: 100, unit: "%", when: (o) => o.mode !== "rank" },
      { key: "x", label: "Value", type: "number", when: (o) => o.mode === "rank" },
    ],
  },
  async run(_, o) {
    const xs = parseList(o.list, 2);
    if (xs.length > 1_000_000) throw new ToolError("Enter up to 1,000,000 numbers.");
    const s = [...xs].sort((a, b) => a - b);
    const rows: [string, string][] = [25, 50, 75, 90, 95, 99].map((p) => [
      `${p}th percentile`,
      fmtSig(quantile(s, p / 100)),
    ]);
    if (o.mode === "rank") {
      const x = Number(o.x);
      if (!Number.isFinite(x)) throw new ToolError("Enter the value to rank.");
      const below = s.filter((v) => v < x).length;
      const equal = s.filter((v) => v === x).length;
      return {
        primary: {
          label: `percentile rank of ${fmtSig(x)}`,
          value: `${fmtSig(((below + equal / 2) / s.length) * 100, 4)}%`,
        },
        rows: [["Values below it", `${below} of ${s.length}`], ["Values equal to it", String(equal)], ...rows],
        note: "Rank = (values below + half the values equal) ÷ count.",
      };
    }
    const p = Number(o.p);
    if (!(p >= 0 && p <= 100)) throw new ToolError("The percentile must be from 0 to 100.");
    return {
      primary: { label: `${fmtSig(p)}th percentile`, value: fmtSig(quantile(s, p / 100)) },
      rows,
      note: "Linear between ranks, as Excel's PERCENTILE.INC.",
    };
  },
  examples: [
    {
      name: "90th percentile",
      input: null,
      expect: (o) =>
        o.primary.value === "90" && row(o, "50th percentile") === "75" && row(o, "25th percentile") === "68.5",
    },
    {
      name: "edge: rank of a value",
      input: null,
      opts: { mode: "rank" },
      expect: (o) => o.primary.value === "59.09%" && row(o, "Values below it") === "6 of 11",
    },
    { name: "invalid: percentile over 100", input: null, opts: { p: 120 }, error: "0 to 100" },
  ],
});
export default def;
