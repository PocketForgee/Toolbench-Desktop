import { calc, row } from "../_lib/calc";
import { amount, fvLump, rate, years } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; t: number };

// FV = P(1 + r)^t, compounded yearly (the convention of Groww's and ET Money's lumpsum calculators).
// Cross-checks: Groww example 1,00,000 at 12% for 10 years → 3,10,585 (3,10,584.82); 5,00,000 at 10% for 3 years →
// 6,65,500.00 by hand; 1 year at 0% → unchanged.
const def = calc<Opt>({
  id: "lumpsum-investment-calculator",
  name: "Lumpsum Investment Calculator",
  category: "Finance",
  keywords: ["lumpsum", "one time investment", "mutual fund lumpsum", "future value", "investment growth"],
  about: "What a one-time investment grows to at an expected yearly return, compounded yearly.",
  options: {
    defaults: { p: 100000, r: 12, t: 10 },
    fields: [
      { key: "p", label: "Invested once", type: "number", min: 0 },
      { key: "r", label: "Expected return", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "For", type: "number", min: 0, unit: "years" },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Amount");
    const A = fvLump(P, rate(o.r, "Return"), years(o.t), 1);
    return {
      primary: { label: `after ${o.t} years`, value: money(A) },
      rows: [
        ["Gain", money(A.minus(P))],
        ["Multiple", `${A.div(P.isZero() ? 1 : P).toDecimalPlaces(2)}×`],
      ],
    };
  },
  examples: [
    {
      name: "Groww: 1 lakh at 12% for 10 years",
      input: null,
      expect: (o) => o.primary.value === "310,584.82" && row(o, "Gain") === "210,584.82",
    },
    {
      name: "5 lakh at 10% for 3 years",
      input: null,
      opts: { p: 500000, r: 10, t: 3 },
      expect: (o) => o.primary.value === "665,500.00",
    },
    { name: "edge: 0% return", input: null, opts: { r: 0, t: 1 }, expect: (o) => o.primary.value === "100,000.00" },
    { name: "invalid: 60% return", input: null, opts: { r: 60 }, error: "from 0 to 50%" },
  ],
});
export default def;
