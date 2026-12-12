import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, d, rate } from "../_lib/fin";
import { D, money } from "../_lib/money";

type Opt = { basic: number; age: number; retire: number; raise: number; r: number; have: number };

// EPF Scheme 1952: employee 12% of basic + DA; employer 12%, of which 8.33% (capped at 8.33% of 15,000 = 1,250 a
// month) goes to EPS (pension) and the rest to EPF. Interest is worked out monthly on the running balance at rate/12
// and credited once a year (EPFO). Rate 8.25% (FY2024-25, EPFO; edit when the new year's rate is notified).
// Cross-checks: basic 15,000 for 1 year at 8.25%, no raise: 1,800 + 550 a month = 2,350 → 28,200 deposits and
// 1,260.19 interest (2,350 × (1 + 2 + … + 12) × 8.25%/12); basic 50,000 caps EPS at 1,250 (employer EPF 4,750);
// 0% interest just sums.
const epsOf = (basic: ReturnType<typeof d>) =>
  D.min(basic.mul(8.33).div(100).toDecimalPlaces(0, D.ROUND_HALF_UP), d(1250));

const def = calc<Opt>({
  id: "epf-calculator",
  name: "EPF Calculator",
  category: "Finance",
  keywords: ["epf", "provident fund", "pf calculator", "epf maturity", "employee provident fund", "pf balance"],
  about:
    "Your EPF balance at retirement from basic pay, yearly raises and the EPF rate: 12% from you, the employer's share after the pension (EPS) part.",
  region: "IN",
  options: {
    defaults: { basic: 15000, age: 30, retire: 31, raise: 0, r: 8.25, have: 0 },
    fields: [
      { key: "basic", label: "Basic + DA", type: "number", min: 0, unit: "a month" },
      { key: "age", label: "Age now", type: "number", min: 15, max: 70, step: 1 },
      { key: "retire", label: "Retire at", type: "number", min: 16, max: 75, step: 1 },
      { key: "raise", label: "Pay rises", type: "number", min: 0, max: 30, step: 0.5, unit: "% a year" },
      { key: "r", label: "EPF rate", type: "number", min: 0, max: 15, step: 0.05, unit: "% a year" },
      { key: "have", label: "Balance now", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    let basic = amount(o.basic, "Basic pay");
    const years = count(o.retire, "Retirement age", 16, 75) - count(o.age, "Age", 15, 70);
    if (years < 1) throw new ToolError("Retirement must be at least a year away.");
    const up = rate(o.raise, "Pay rise", 0, 30).div(100);
    const i = rate(o.r, "EPF rate", 0, 15).div(1200);
    let bal = amount(o.have, "Balance now");
    let deposits = d(0);
    let interest = d(0);
    for (let y = 0; y < years; y++) {
      if (y) basic = basic.mul(up.plus(1));
      const eps = epsOf(basic);
      const month = basic.mul(24).div(100).minus(eps);
      let yearInt = d(0);
      for (let m = 0; m < 12; m++) {
        bal = bal.plus(month);
        deposits = deposits.plus(month);
        yearInt = yearInt.plus(bal.mul(i));
      }
      bal = bal.plus(yearInt);
      interest = interest.plus(yearInt);
    }
    return {
      primary: { label: `at ${o.retire}`, value: money(bal) },
      rows: [
        ["You and your employer put in", money(deposits)],
        ["Interest", money(interest)],
        ["EPS (pension) share now", money(epsOf(amount(o.basic, "Basic pay")))],
      ],
    };
  },
  examples: [
    {
      name: "15,000 basic for a year at 8.25%",
      input: null,
      expect: (o) => row(o, "You and your employer put in") === "28,200.00" && row(o, "Interest") === "1,260.19",
    },
    {
      name: "EPS is capped at 1,250",
      input: null,
      opts: { basic: 50000 },
      expect: (o) => row(o, "EPS (pension) share now") === "1,250.00",
    },
    { name: "edge: 0% sums", input: null, opts: { r: 0 }, expect: (o) => o.primary.value === "28,200.00" },
    { name: "invalid: retire before now", input: null, opts: { age: 40, retire: 35 }, error: "at least a year" },
  ],
});
export default def;
