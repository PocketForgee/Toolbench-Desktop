import { calc, row } from "../_lib/calc";
import { amount, rate, years } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; t: number };

// Future cost = P(1 + i)^t; today's money then buys P / (1 + i)^t. Cross-checks: 1,00,000 at 6% for 10 years →
// 1,79,084.77 and 55,839.48; 100 at 2% for 35 years (Fed target) → 199.99; 0% leaves it unchanged.
const def = calc<Opt>({
  id: "inflation-calculator",
  name: "Inflation Calculator",
  category: "Finance",
  keywords: ["inflation", "future cost", "purchasing power", "value of money", "price rise"],
  about:
    "What something costing this much today will cost in some years at a steady inflation rate, and what today's money will be worth then.",
  options: {
    defaults: { p: 100000, r: 6, t: 10 },
    fields: [
      { key: "p", label: "Amount today", type: "number", min: 0 },
      { key: "r", label: "Inflation", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "Years", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Amount");
    const f = rate(o.r, "Inflation")
      .div(100)
      .plus(1)
      .pow(years(o.t, "Years", 100));
    return {
      primary: { label: `will cost in ${o.t} years`, value: money(P.mul(f)) },
      rows: [
        ["Today's money will be worth", money(P.div(f))],
        ["Prices rise by", `${f.minus(1).mul(100).toDecimalPlaces(2)}%`],
      ],
    };
  },
  examples: [
    {
      name: "1,00,000 at 6% for 10 years",
      input: null,
      expect: (o) => o.primary.value === "179,084.77" && row(o, "Today's money will be worth") === "55,839.48",
    },
    {
      name: "100 at 2% for 35 years about doubles",
      input: null,
      opts: { p: 100, r: 2, t: 35 },
      expect: (o) => o.primary.value === "199.99",
    },
    { name: "edge: 0% inflation", input: null, opts: { r: 0 }, expect: (o) => o.primary.value === "100,000.00" },
    { name: "invalid: 0 years", input: null, opts: { t: 0 }, error: "above 0" },
  ],
});
export default def;
