import { calc, row } from "../_lib/calc";
import { amount, d, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { spend: number; wr: number; have: number; save: number; r: number };

// FIRE number = yearly spending ÷ safe withdrawal rate (4% from the Trinity study → 25×). Years to reach it: grow
// savings at the real return (after inflation) and add a year's savings at each year end until the pot reaches the
// number. Cross-checks: 40,000 a year at 4% → 1,000,000; from 0 saving 25,000 a year at 7% → 20 years (19.73 by
// log(1 + 1,000,000 × 0.07 / 25,000) / log 1.07); at 0% → 40 years.
const def = calc<Opt>({
  id: "fire-calculator",
  name: "FIRE Calculator",
  category: "Finance",
  keywords: ["fire", "financial independence", "retire early", "4% rule", "fire number", "safe withdrawal rate"],
  about:
    "Your FIRE number from yearly spending and a safe withdrawal rate, and how many years of saving it takes to get there.",
  options: {
    defaults: { spend: 40000, wr: 4, have: 0, save: 25000, r: 7 },
    fields: [
      { key: "spend", label: "Yearly spending", type: "number", min: 0 },
      { key: "wr", label: "Withdrawal rate", type: "number", min: 1, max: 10, step: 0.25, unit: "%" },
      { key: "have", label: "Invested now", type: "number", min: 0 },
      { key: "save", label: "You save", type: "number", min: 0, unit: "a year" },
      { key: "r", label: "Real return (after inflation)", type: "number", min: 0, max: 20, step: 0.5, unit: "%" },
    ],
  },
  async run(_, o) {
    const target = amount(o.spend, "Spending").div(rate(o.wr, "Withdrawal rate", 1, 10).div(100));
    const save = amount(o.save, "Savings");
    const g = rate(o.r, "Return", 0, 20).div(100).plus(1);
    let pot = amount(o.have, "Invested now");
    let y = 0;
    while (pot.lt(target) && y < 100) {
      pot = pot.mul(g).plus(save);
      y++;
    }
    return {
      primary: { label: "your FIRE number", value: money(target) },
      rows: [
        ["Years to get there", pot.gte(target) ? String(y) : "more than 100"],
        ["Pot then", money(pot)],
        [
          "Multiple of spending",
          `${d(100)
            .div(rate(o.wr, "Withdrawal rate", 1, 10))
            .toDecimalPlaces(1)}×`,
        ],
      ],
    };
  },
  examples: [
    {
      name: "40,000 a year at 4%",
      input: null,
      expect: (o) => o.primary.value === "1,000,000.00" && row(o, "Years to get there") === "20",
    },
    {
      name: "at 0% it takes 40 years",
      input: null,
      opts: { r: 0 },
      expect: (o) => row(o, "Years to get there") === "40",
    },
    {
      name: "edge: already there",
      input: null,
      opts: { have: 2000000 },
      expect: (o) => row(o, "Years to get there") === "0",
    },
    { name: "invalid: 0.5% withdrawal", input: null, opts: { wr: 0.5 }, error: "Withdrawal rate" },
  ],
});
export default def;
