import { calc, row } from "../_lib/calc";
import { amount, d, rate } from "../_lib/fin";
import { D, money, pct } from "../_lib/money";

type Opt = { cost: number; back: number; years: number };

// ROI = (return − cost) / cost; annualised = (return / cost)^(1/years) − 1. Cross-checks: 10,000 → 15,000 over 3
// years → 50.00%, 14.47% a year (CAGR); a loss to 8,000 → −20.00%; 0 years shows no annual rate.
const def = calc<Opt>({
  id: "roi-calculator",
  name: "ROI Calculator",
  category: "Finance",
  keywords: ["roi", "return on investment", "profit percentage", "annualized return", "investment gain", "cagr"],
  about: "Return on investment: the gain, the ROI as a percentage, and the yearly rate it works out to.",
  options: {
    defaults: { cost: 10000, back: 15000, years: 3 },
    fields: [
      { key: "cost", label: "Amount invested", type: "number", min: 0 },
      { key: "back", label: "Amount returned", type: "number", min: 0 },
      { key: "years", label: "Over", type: "number", min: 0, max: 100, step: 0.5, unit: "years" },
    ],
  },
  async run(_, o) {
    const cost = amount(o.cost, "Amount invested", 0.01);
    const back = amount(o.back, "Amount returned");
    const y = rate(o.years, "Years", 0, 100);
    const ann = y.isZero() || back.isZero() ? null : D.pow(back.div(cost), d(1).div(y)).minus(1).mul(100);
    return {
      primary: { label: "ROI", value: pct(back.minus(cost).div(cost).mul(100)) },
      rows: [
        ["Gain", money(back.minus(cost))],
        ["A year", ann ? pct(ann) : "–"],
      ],
    };
  },
  examples: [
    {
      name: "10,000 to 15,000 in 3 years",
      input: null,
      expect: (o) => o.primary.value === "50.00%" && row(o, "A year") === "14.47%",
    },
    { name: "a loss", input: null, opts: { back: 8000 }, expect: (o) => o.primary.value === "−20.00%" },
    { name: "edge: no time span", input: null, opts: { years: 0 }, expect: (o) => row(o, "A year") === "–" },
    { name: "invalid: nothing invested", input: null, opts: { cost: 0 }, error: "Amount invested" },
  ],
});
export default def;
