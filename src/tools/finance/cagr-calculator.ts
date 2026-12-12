import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d, years } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { start: number; end: number; t: number };

// CAGR = (end / start)^(1/years) − 1 (CFA Institute, compound annual growth rate).
// Cross-checks: 10,000 → 20,000 in 5 years = 14.87% (doubling); 100 → 200 in 10 years = 7.18%; 1,000 → 500 in 2 years = −29.29%.
const def = calc<Opt>({
  id: "cagr-calculator",
  name: "CAGR Calculator",
  category: "Finance",
  keywords: ["cagr", "compound annual growth rate", "annualised return", "growth rate", "investment growth"],
  about: "The steady yearly growth rate that turns a starting value into an ending value over some years.",
  options: {
    defaults: { start: 10000, end: 20000, t: 5 },
    fields: [
      { key: "start", label: "Starting value", type: "number", min: 0 },
      { key: "end", label: "Ending value", type: "number", min: 0 },
      { key: "t", label: "Years", type: "number", min: 0, step: 0.5 },
    ],
  },
  async run(_, o) {
    const a = amount(o.start, "Starting value");
    const b = amount(o.end, "Ending value");
    const t = years(o.t, "Years", 200);
    if (a.isZero()) throw new ToolError("The starting value must be above 0.");
    const g = b.div(a).pow(d(1).div(t)).minus(1).mul(100);
    return {
      primary: { label: "a year, compounded", value: pct(g) },
      rows: [
        ["Total change", pct(b.div(a).minus(1).mul(100))],
        ["Gain", money(b.minus(a))],
      ],
    };
  },
  examples: [
    {
      name: "doubling in 5 years is 14.87%",
      input: null,
      expect: (o) => o.primary.value === "14.87%" && row(o, "Total change") === "100.00%",
    },
    {
      name: "100 → 200 in 10 years is 7.18%",
      input: null,
      opts: { start: 100, end: 200, t: 10 },
      expect: (o) => o.primary.value === "7.18%",
    },
    {
      name: "edge: a loss, 1,000 → 500 in 2 years",
      input: null,
      opts: { start: 1000, end: 500, t: 2 },
      expect: (o) => o.primary.value === "−29.29%",
    },
    { name: "invalid: start 0", input: null, opts: { start: 0 }, error: "above 0" },
  ],
});
export default def;
