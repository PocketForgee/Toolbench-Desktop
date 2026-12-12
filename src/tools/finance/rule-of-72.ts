import { fmtNum } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { mode: string; v: number };

// Rule of 72: years to double ≈ 72 ÷ rate%; exact: ln 2 ÷ ln(1 + r). At 8%: 9 by the rule, 9.01 exactly.
const def = calc<Opt>({
  id: "rule-of-72",
  name: "Rule of 72",
  category: "Finance",
  keywords: ["rule of 72", "doubling time", "years to double", "rule of 70", "double money"],
  about:
    "How long money takes to double at a yearly rate (72 ÷ rate), or the rate that doubles it in so many years, with the exact figure beside the shortcut.",
  options: {
    defaults: { mode: "rate", v: 8 },
    fields: [
      {
        key: "mode",
        label: "I know the",
        type: "segmented",
        choices: [
          ["rate", "Rate"],
          ["years", "Years"],
        ],
      },
      { key: "v", label: "Value", type: "number", min: 0.01, step: 0.1 },
    ],
  },
  async run(_, { mode, v }) {
    if (!(v > 0 && v <= 1000)) throw new ToolError("Enter a value above 0 (up to 1,000).");
    if (mode === "rate")
      return {
        primary: { label: `years to double at ${fmtNum(v)}%`, value: fmtNum(72 / v) },
        rows: [
          ["Exact (compounded yearly)", fmtNum(Math.log(2) / Math.log(1 + v / 100))],
          ["Rule of 70", fmtNum(70 / v)],
        ],
      };
    if (mode === "years")
      return {
        primary: { label: `rate that doubles in ${fmtNum(v)} years`, value: `${fmtNum(72 / v)}%` },
        rows: [["Exact (compounded yearly)", `${fmtNum((2 ** (1 / v) - 1) * 100)}%`]],
      };
    throw new ToolError("Pick rate or years.");
  },
  examples: [
    {
      name: "8% doubles in 9 years (9.01 exactly)",
      input: null,
      expect: (o) => o.primary.value === "9" && row(o, "Exact (compounded yearly)") === "9.01",
    },
    {
      name: "to double in 6 years: 12% (12.25% exactly)",
      input: null,
      opts: { mode: "years", v: 6 },
      expect: (o) => o.primary.value === "12%" && row(o, "Exact (compounded yearly)") === "12.25%",
    },
    { name: "edge: 72% doubles in about a year", input: null, opts: { v: 72 }, expect: (o) => o.primary.value === "1" },
    { name: "invalid: 0%", input: null, opts: { v: 0 }, error: "above 0" },
  ],
});
export default def;
