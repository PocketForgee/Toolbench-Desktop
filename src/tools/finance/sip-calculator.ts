import { calc, row } from "../_lib/calc";
import { amount, fvSeries, rate, years } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; t: number };

// FV = P × ((1+i)^n − 1)/i × (1+i), i = yearly rate/12, paid at the start of each month (AMFI / Groww convention).
// Cross-checks: Groww 10,000 a month at 12% for 10 years → 23,23,391 (23,23,390.76); 5,000 at 0% for 1 year → 60,000;
// SEBI investor-education example 1,000 a month at 12% for 1 year → 12,809.33.
const def = calc<Opt>({
  id: "sip-calculator",
  name: "SIP Calculator",
  category: "Finance",
  keywords: ["sip", "systematic investment plan", "mutual fund sip", "monthly investment", "sip returns"],
  about:
    "What a monthly SIP grows to at an expected yearly return (monthly compounding, paid at the start of each month).",
  options: {
    defaults: { p: 10000, r: 12, t: 10 },
    fields: [
      { key: "p", label: "Every month", type: "number", min: 0 },
      { key: "r", label: "Expected return", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "For", type: "number", min: 0, unit: "years" },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Monthly amount");
    const n = Math.max(1, Math.round(years(o.t) * 12));
    const A = fvSeries(P, rate(o.r, "Return").div(1200), n, true);
    const put = P.mul(n);
    return {
      primary: { label: `after ${n} months`, value: money(A) },
      rows: [
        ["You invest", money(put)],
        ["Estimated returns", money(A.minus(put))],
      ],
    };
  },
  examples: [
    {
      name: "Groww: 10,000 a month at 12% for 10 years",
      input: null,
      expect: (o) => o.primary.value === "2,323,390.76" && row(o, "You invest") === "1,200,000.00",
    },
    {
      name: "1,000 a month at 12% for a year",
      input: null,
      opts: { p: 1000, t: 1 },
      expect: (o) => o.primary.value === "12,809.33",
    },
    {
      name: "edge: 0% return",
      input: null,
      opts: { p: 5000, r: 0, t: 1 },
      expect: (o) => o.primary.value === "60,000.00",
    },
    { name: "invalid: negative amount", input: null, opts: { p: -1 }, error: "Monthly amount" },
  ],
});
export default def;
