import { calc, row } from "../_lib/calc";
import { amount, d, rate, years } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; w: number; r: number; t: number };

// Each month the balance earns r/12, then the withdrawal is taken (closed form: P(1+i)^n − W((1+i)^n − 1)/i).
// Cross-checks: 10,00,000 withdrawing 10,000 a month at 8% for 5 years → 7,55,077.15 (closed form); 0% return just
// subtracts; withdrawing more than the balance runs out in the right month.
const def = calc<Opt>({
  id: "swp-calculator",
  name: "SWP Calculator",
  category: "Finance",
  keywords: [
    "swp",
    "systematic withdrawal plan",
    "monthly withdrawal",
    "retirement income",
    "withdraw from mutual fund",
  ],
  about: "A fixed monthly withdrawal from an invested sum: what's left after some years, or the month it runs out.",
  options: {
    defaults: { p: 1000000, w: 10000, r: 8, t: 5 },
    fields: [
      { key: "p", label: "Invested", type: "number", min: 0 },
      { key: "w", label: "Withdraw every month", type: "number", min: 0 },
      { key: "r", label: "Expected return", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "For", type: "number", min: 0, unit: "years" },
    ],
  },
  async run(_, o) {
    let bal = amount(o.p, "Invested");
    const W = amount(o.w, "Withdrawal");
    const i = rate(o.r, "Return").div(1200);
    const n = Math.max(1, Math.round(years(o.t) * 12));
    let taken = d(0);
    let out = 0;
    for (let m = 1; m <= n; m++) {
      bal = bal.mul(i.plus(1));
      const x = W.gt(bal) ? bal : W;
      bal = bal.minus(x);
      taken = taken.plus(x);
      if (bal.isZero() && !out) out = m;
    }
    return {
      primary: { label: out ? `runs out in month ${out}` : `left after ${n} months`, value: money(bal) },
      rows: [
        ["Withdrawn in all", money(taken)],
        ["Growth on the balance", money(bal.plus(taken).minus(d(o.p)))],
      ],
    };
  },
  examples: [
    {
      name: "10 lakh, 10,000 a month, 8%, 5 years",
      input: null,
      expect: (o) => o.primary.value === "755,077.15" && row(o, "Withdrawn in all") === "600,000.00",
    },
    { name: "0% return just subtracts", input: null, opts: { r: 0 }, expect: (o) => o.primary.value === "400,000.00" },
    {
      name: "edge: runs out",
      input: null,
      opts: { p: 100000, w: 30000, r: 0, t: 1 },
      expect: (o) => o.primary.label === "runs out in month 4" && row(o, "Withdrawn in all") === "100,000.00",
    },
    { name: "invalid: no years", input: null, opts: { t: 0 }, error: "above 0" },
  ],
});
export default def;
