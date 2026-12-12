import { calc, row } from "../_lib/calc";
import { amount, d, rate, sum, years } from "../_lib/fin";
import { money } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { p: number; up: number; r: number; t: number };

/** Month by month: the SIP rises by `up`% every 12 months; each payment at the month's start grows monthly. */
export function stepUp(P: Dec, up: Dec, r: Dec, months: number) {
  const i = r.div(1200);
  let bal = d(0);
  const paid: Dec[] = [];
  for (let m = 0; m < months; m++) {
    const pay = P.mul(
      up
        .div(100)
        .plus(1)
        .pow(Math.floor(m / 12)),
    );
    paid.push(pay);
    bal = bal.plus(pay).mul(i.plus(1));
  }
  return { fv: bal, put: sum(paid), last: paid[paid.length - 1] ?? d(0) };
}

// Cross-checks: 0% step-up equals the plain SIP (10,000 at 12% for 10 years → 23,23,390.76); 0% return and 10% step-up
// over 2 years sums 1,20,000 + 1,32,000 = 2,52,000; the total put in over 10 years is 1,20,000 × (1.1¹⁰ − 1)/0.1
// = 19,12,490.95 (geometric series). Bank calculators differ by how they compound the step; this one is month by month.
const def = calc<Opt>({
  id: "step-up-sip-calculator",
  name: "Step-up SIP Calculator",
  category: "Finance",
  keywords: ["step up sip", "top up sip", "increasing sip", "annual increase sip", "sip with step up"],
  about:
    "A SIP that rises by a percentage every year, as pay rises. Shows what it grows to next to the amount you put in.",
  options: {
    defaults: { p: 10000, up: 10, r: 12, t: 10 },
    fields: [
      { key: "p", label: "Starting monthly SIP", type: "number", min: 0 },
      { key: "up", label: "Raise it every year by", type: "number", min: 0, max: 50, unit: "%" },
      { key: "r", label: "Expected return", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "For", type: "number", min: 1, step: 1, unit: "years" },
    ],
  },
  async run(_, o) {
    const n = Math.max(1, Math.round(years(o.t, "Years", 50) * 12));
    const s = stepUp(amount(o.p, "Monthly SIP"), rate(o.up, "Step-up"), rate(o.r, "Return"), n);
    return {
      primary: { label: `after ${n} months`, value: money(s.fv) },
      rows: [
        ["You invest", money(s.put)],
        ["Estimated returns", money(s.fv.minus(s.put))],
        ["Last monthly SIP", money(s.last)],
      ],
    };
  },
  examples: [
    {
      name: "no step-up equals a plain SIP",
      input: null,
      opts: { up: 0 },
      expect: (o) => o.primary.value === "2,323,390.76",
    },
    {
      name: "0% return, 10% step-up, 2 years",
      input: null,
      opts: { r: 0, t: 2 },
      expect: (o) => o.primary.value === "252,000.00" && row(o, "Last monthly SIP") === "11,000.00",
    },
    {
      name: "edge: 10,000 rising 10% a year at 12% for 10 years",
      input: null,
      expect: (o) =>
        o.primary.value === "3,374,326.26" &&
        row(o, "You invest") === "1,912,490.95" &&
        row(o, "Last monthly SIP") === "23,579.48",
    },
    { name: "invalid: 0 years", input: null, opts: { t: 0 }, error: "above 0" },
  ],
});
export default def;
