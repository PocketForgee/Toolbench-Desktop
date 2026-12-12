import { calc, row } from "../_lib/calc";
import { amount, count, fvSeries, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { pay: number; r: number; years: number };

// PPF: one deposit a year (by 5 April to earn that year's interest), interest compounded yearly; 500 to 1,50,000 a
// year; 15 years, then extendable in blocks of 5. Rate 7.1% for Q3 FY2026-27 (Ministry of Finance notification;
// unchanged since April 2020; edit it when the quarterly rate changes).
// Cross-checks: 1,50,000 a year for 15 years at 7.1% → 40,68,209.22 (SBI/Post Office PPF calculators show 40,68,209);
// 500 a year at 0% → 7,500; 20 years (one extension) at 7.1% → 66,58,288.17.
const def = calc<Opt>({
  id: "ppf-calculator",
  name: "PPF Calculator",
  category: "Finance",
  keywords: ["ppf", "public provident fund", "ppf maturity", "ppf interest", "80c", "ppf calculator"],
  about:
    "Public Provident Fund maturity for a yearly deposit over 15 years (or extended by 5-year blocks), at the current rate.",
  region: "IN",
  options: {
    defaults: { pay: 150000, r: 7.1, years: 15 },
    fields: [
      { key: "pay", label: "Every year (by 5 April)", type: "number", min: 500, max: 150000 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 15, step: 0.05, unit: "% a year" },
      {
        key: "years",
        label: "Years",
        type: "segmented",
        choices: [
          [15, "15"],
          [20, "20"],
          [25, "25"],
          [30, "30"],
          [35, "35"],
        ],
      },
    ],
  },
  async run(_, o) {
    const P = amount(o.pay, "Yearly deposit", 500, 150000);
    const n = count(Number(o.years), "Years", 15, 50);
    const A = fvSeries(P, rate(o.r, "Interest rate", 0, 15).div(100), n, true);
    return {
      primary: { label: `after ${n} years, tax-free`, value: money(A) },
      rows: [
        ["You deposit", money(P.mul(n))],
        ["Interest", money(A.minus(P.mul(n)))],
      ],
    };
  },
  examples: [
    {
      name: "1.5 lakh a year for 15 years at 7.1%",
      input: null,
      expect: (o) => o.primary.value === "4,068,209.22" && row(o, "You deposit") === "2,250,000.00",
    },
    {
      name: "edge: 500 a year at 0%",
      input: null,
      opts: { pay: 500, r: 0 },
      expect: (o) => o.primary.value === "7,500.00",
    },
    {
      name: "one 5-year extension",
      input: null,
      opts: { years: 20 as never },
      expect: (o) => o.primary.value === "6,658,288.17",
    },
    { name: "invalid: over the 1.5 lakh limit", input: null, opts: { pay: 200000 }, error: "from 500 to 150,000" },
  ],
});
export default def;
