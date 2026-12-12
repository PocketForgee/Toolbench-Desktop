import { fmtSig, MINUS } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { from: number; to: number };

const def = calc<Opt>({
  id: "percentage-change",
  name: "Percentage Change",
  category: "Utilities",
  keywords: ["percentage change", "percent increase", "percent decrease", "growth percentage", "percentage difference"],
  about: "The change from one value to another as a percentage, plus the percentage difference between them.",
  options: {
    defaults: { from: 80, to: 100 },
    fields: [
      { key: "from", label: "From", type: "number" },
      { key: "to", label: "To", type: "number" },
    ],
  },
  async run(_, { from, to }) {
    if (!Number.isFinite(from) || !Number.isFinite(to)) throw new ToolError("Enter both values.");
    if (from === 0) throw new ToolError("A change from 0 has no percentage. Enter a starting value other than 0.");
    const ch = ((to - from) / Math.abs(from)) * 100;
    const avg = (Math.abs(from) + Math.abs(to)) / 2;
    const sign = (n: number) => (n > 0 ? "+" : n < 0 ? MINUS : "") + fmtSig(Math.abs(n));
    return {
      primary: { label: ch >= 0 ? "increase" : "decrease", value: `${sign(ch)}%` },
      rows: [
        ["Difference", sign(to - from)],
        ["Percentage difference", avg ? `${fmtSig((Math.abs(to - from) / avg) * 100)}%` : "0%"],
        ["Ratio", `${fmtSig(to / from)}×`],
      ],
    };
  },
  examples: [
    { name: "80 to 100 is +25%", input: null, expect: (o) => o.primary.value === "+25%" },
    {
      name: "100 to 80 is −20% (not −25%)",
      input: null,
      opts: { from: 100, to: 80 },
      expect: (o) => o.primary.value === "−20%",
    },
    {
      name: "edge: percentage difference is symmetric",
      input: null,
      expect: (o) => row(o, "Percentage difference") === "22.22222222%",
    },
    { name: "invalid: from 0", input: null, opts: { from: 0, to: 5 }, error: "from 0" },
  ],
});
export default def;
