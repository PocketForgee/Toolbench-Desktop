import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; t: number; unit: string };

// I = P × R × T / 100 (T in years; days over 365, the Indian banks' convention for short deposits).
// Cross-checks by hand: 10,000 at 8% for 3 years → 2,400; 50,000 at 6% for 90 days → 739.73; 5,000 at 12% for 18 months → 900.
const def = calc<Opt>({
  id: "simple-interest",
  name: "Simple Interest",
  category: "Finance",
  keywords: ["simple interest", "si formula", "prt/100", "interest calculator", "flat interest"],
  about: "Interest = principal × rate × time ÷ 100, with time in years, months or days (days over 365).",
  options: {
    defaults: { p: 10000, r: 8, t: 3, unit: "y" },
    fields: [
      { key: "p", label: "Principal", type: "number", min: 0 },
      { key: "r", label: "Rate", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "Time", type: "number", min: 0 },
      {
        key: "unit",
        label: "Time in",
        type: "segmented",
        choices: [
          ["y", "Years"],
          ["m", "Months"],
          ["d", "Days"],
        ],
      },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Principal");
    const r = rate(o.r);
    if (!Number.isFinite(o.t) || o.t < 0 || o.t > 36500) throw new ToolError("Time must be 0 or more.");
    const per = { y: 1, m: 12, d: 365 }[o.unit as "y"];
    if (!per) throw new ToolError("Pick years, months or days.");
    const I = P.mul(r)
      .mul(o.t)
      .div(100 * per);
    return {
      primary: { label: "interest", value: money(I) },
      rows: [["Total (principal + interest)", money(P.plus(I))]],
    };
  },
  examples: [
    {
      name: "10,000 at 8% for 3 years",
      input: null,
      expect: (o) => o.primary.value === "2,400.00" && row(o, "Total (principal + interest)") === "12,400.00",
    },
    {
      name: "50,000 at 6% for 90 days",
      input: null,
      opts: { p: 50000, r: 6, t: 90, unit: "d" },
      expect: (o) => o.primary.value === "739.73",
    },
    {
      name: "5,000 at 12% for 18 months",
      input: null,
      opts: { p: 5000, r: 12, t: 18, unit: "m" },
      expect: (o) => o.primary.value === "900.00",
    },
    { name: "invalid: negative time", input: null, opts: { t: -1 }, error: "0 or more" },
  ],
});
export default def;
