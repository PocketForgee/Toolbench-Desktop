import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { income: number; costs: number; tax: number; margin: number; hours: number; weeks: number };

// Rate = (take-home goal ÷ (1 − tax) + business costs) × (1 + margin) ÷ billable hours a year.
// Cross-checks: 12,00,000 goal, 2,00,000 costs, 0% tax, 0% margin, 25 h × 46 weeks → 14,00,000 / 1,150 = 1,217.39 an
// hour; 30% tax on a 7,00,000 goal → 10,00,000 before tax; a day is 8 billable hours at the hourly rate.
const def = calc<Opt>({
  id: "freelance-rate-calculator",
  name: "Freelance Rate Calculator",
  category: "Finance",
  keywords: ["freelance rate", "hourly rate", "consulting rate", "day rate", "how much to charge", "billable hours"],
  about:
    "The hourly and day rate to charge as a freelancer to reach your take-home goal after tax, business costs, time off and non-billable hours.",
  options: {
    defaults: { income: 1200000, costs: 200000, tax: 0, margin: 0, hours: 25, weeks: 46 },
    fields: [
      { key: "income", label: "Take-home goal", type: "number", min: 0, unit: "a year" },
      { key: "costs", label: "Business costs", type: "number", min: 0, unit: "a year" },
      { key: "tax", label: "Tax on profit", type: "number", min: 0, max: 70, unit: "%" },
      { key: "margin", label: "Buffer / profit", type: "number", min: 0, max: 200, unit: "%" },
      { key: "hours", label: "Billable hours a week", type: "number", min: 1, max: 80, step: 1 },
      { key: "weeks", label: "Working weeks a year", type: "number", min: 1, max: 52, step: 1 },
    ],
  },
  async run(_, o) {
    const goal = amount(o.income, "Take-home goal");
    const t = rate(o.tax, "Tax", 0, 70).div(100);
    if (t.gte(1)) throw new ToolError("Tax must be under 100%.");
    const pre = goal.div(d(1).minus(t));
    const need = pre.plus(amount(o.costs, "Business costs")).mul(rate(o.margin, "Buffer", 0, 200).div(100).plus(1));
    const hrs = rate(o.hours, "Billable hours", 1, 80).mul(rate(o.weeks, "Working weeks", 1, 52));
    const hourly = need.div(hrs);
    return {
      primary: { label: "an hour", value: money(hourly) },
      rows: [
        ["A day (8 h)", money(hourly.mul(8))],
        ["To bill a year", money(need)],
        ["Before tax", money(pre)],
        ["Billable hours a year", hrs.toString()],
      ],
    };
  },
  examples: [
    {
      name: "12 lakh goal, 2 lakh costs",
      input: null,
      expect: (o) => o.primary.value === "1,217.39" && row(o, "Billable hours a year") === "1150",
    },
    {
      name: "30% tax on 7 lakh",
      input: null,
      opts: { income: 700000, tax: 30 },
      expect: (o) => row(o, "Before tax") === "1,000,000.00",
    },
    {
      name: "edge: day rate",
      input: null,
      opts: { income: 920000, costs: 0, hours: 20 },
      expect: (o) => o.primary.value === "1,000.00" && row(o, "A day (8 h)") === "8,000.00",
    },
    { name: "invalid: 0 hours", input: null, opts: { hours: 0 }, error: "Billable hours" },
  ],
});
export default def;
