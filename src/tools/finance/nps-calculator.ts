import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, fvSeries, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { pay: number; age: number; r: number; annuity: number; ar: number };

// NPS Tier I: contributions until 60; at exit at least 40% buys an annuity, up to 60% is a tax-free lump sum (PFRDA
// exit regulations). Corpus as a monthly SIP at the expected return (paid at the start of each month).
// Cross-checks: 5,000 a month from 30 at 10% → 1,13,96,626.62 (same as the SIP formula); 40% of the corpus at a 6%
// annuity → pension = annuity part × 6% / 12; 0% return sums the contributions.
const def = calc<Opt>({
  id: "nps-calculator",
  name: "NPS Calculator",
  category: "Finance",
  keywords: ["nps", "national pension system", "nps pension", "nps corpus", "80ccd", "annuity"],
  about:
    "National Pension System corpus at 60 from a monthly contribution, then the tax-free lump sum and the monthly pension from the annuity part.",
  region: "IN",
  options: {
    defaults: { pay: 5000, age: 30, r: 10, annuity: 40, ar: 6 },
    fields: [
      { key: "pay", label: "Every month", type: "number", min: 500 },
      { key: "age", label: "Age now", type: "number", min: 18, max: 69, step: 1 },
      { key: "r", label: "Expected return", type: "number", min: 0, max: 20, step: 0.5, unit: "% a year" },
      { key: "annuity", label: "Annuity share at 60", type: "number", min: 40, max: 100, unit: "%" },
      { key: "ar", label: "Annuity rate", type: "number", min: 0, max: 15, step: 0.1, unit: "% a year" },
    ],
  },
  async run(_, o) {
    const P = amount(o.pay, "Monthly contribution", 500);
    const age = count(o.age, "Age", 18, 69);
    if (age >= 60) throw new ToolError("NPS contributions run until 60: enter an age under 60.");
    const n = (60 - age) * 12;
    const corpus = fvSeries(P, rate(o.r, "Return", 0, 20).div(1200), n, true);
    const a = corpus.mul(rate(o.annuity, "Annuity share", 40, 100)).div(100);
    return {
      primary: { label: "pension a month from 60", value: money(a.mul(rate(o.ar, "Annuity rate", 0, 15)).div(1200)) },
      rows: [
        ["Corpus at 60", money(corpus)],
        ["Lump sum (tax-free)", money(corpus.minus(a))],
        ["Buys the annuity", money(a)],
        ["You put in", money(P.mul(n))],
      ],
    };
  },
  examples: [
    { name: "5,000 a month from 30 at 10%", input: null, expect: (o) => row(o, "Corpus at 60") === "11,396,626.62" },
    {
      name: "pension from a 40% annuity at 6%",
      input: null,
      opts: { r: 0, age: 59, pay: 10000 },
      expect: (o) => row(o, "Corpus at 60") === "120,000.00" && o.primary.value === "240.00",
    },
    {
      name: "edge: all of it as annuity",
      input: null,
      opts: { annuity: 100, r: 0, age: 59, pay: 10000 },
      expect: (o) => row(o, "Lump sum (tax-free)") === "0.00" && o.primary.value === "600.00",
    },
    { name: "invalid: 30% annuity", input: null, opts: { annuity: 30 }, error: "from 40 to 100%" },
  ],
});
export default def;
