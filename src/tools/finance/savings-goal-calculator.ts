import { calc, row } from "../_lib/calc";
import { amount, d, fvLump, rate, years } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { goal: number; have: number; r: number; t: number };

// Monthly saving s with deposits at each month end, compounding monthly: have(1+i)^n + s·((1+i)^n − 1)/i = goal.
// Cross-checks: Excel PMT(8%/12, 60, 0, −1,000,000) = 13,609.73; 0% splits evenly (1,000,000 / 60 = 16,666.67);
// a goal already met needs 0.
const def = calc<Opt>({
  id: "savings-goal-calculator",
  name: "Savings Goal Calculator",
  category: "Finance",
  keywords: ["savings goal", "how much to save", "monthly saving", "save for goal", "target amount"],
  about:
    "How much to put away each month to reach a goal by a date, counting what you have now and the interest it all earns.",
  options: {
    defaults: { goal: 1000000, have: 0, r: 8, t: 5 },
    fields: [
      { key: "goal", label: "Goal", type: "number", min: 0 },
      { key: "have", label: "Saved already", type: "number", min: 0 },
      { key: "r", label: "Interest or return", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "In", type: "number", min: 0, unit: "years" },
    ],
  },
  async run(_, o) {
    const goal = amount(o.goal, "Goal");
    const have = amount(o.have, "Saved already");
    const r = rate(o.r, "Return");
    const t = years(o.t, "Years", 60);
    const n = Math.max(1, Math.round(t * 12));
    const i = r.div(1200);
    const grown = fvLump(have, r, n / 12, 12);
    const gap = goal.minus(grown);
    const s = gap.lte(0) ? d(0) : i.isZero() ? gap.div(n) : gap.mul(i).div(i.plus(1).pow(n).minus(1));
    return {
      primary: { label: `a month for ${n} months`, value: money(s) },
      rows: [
        ["You'll put in", money(s.mul(n).plus(have))],
        ["Interest does", money(goal.minus(s.mul(n)).minus(have).gt(0) ? goal.minus(s.mul(n)).minus(have) : 0)],
        ["Saved already grows to", money(grown)],
      ],
    };
  },
  examples: [
    { name: "Excel PMT: 10 lakh in 5 years at 8%", input: null, expect: (o) => o.primary.value === "13,609.73" },
    { name: "0% splits evenly", input: null, opts: { r: 0 }, expect: (o) => o.primary.value === "16,666.67" },
    {
      name: "edge: goal already met",
      input: null,
      opts: { have: 2000000 },
      expect: (o) => o.primary.value === "0.00" && row(o, "Saved already grows to") === "2,979,691.42",
    },
    { name: "invalid: no time", input: null, opts: { t: 0 }, error: "above 0" },
  ],
});
export default def;
