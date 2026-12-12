import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { pay: number; per: string; hours: number; weeks: number };

const PER = { hour: "an hour", day: "a day", week: "a week", month: "a month", year: "a year" } as const;

// Year = hourly × hours a week × weeks a year; a day is a fifth of a week; a month is a twelfth of a year.
// Cross-checks: 25 an hour, 40 h, 52 weeks → 52,000.00 a year, 4,333.33 a month (US DOL convention: 2,080 h);
// 52,000 a year → 25.00 an hour; 50 weeks with 2 unpaid → 50,000.
const def = calc<Opt>({
  id: "hourly-annual-salary",
  name: "Hourly ↔ Annual Salary",
  category: "Finance",
  keywords: ["hourly to salary", "salary to hourly", "annual salary", "hourly wage", "per hour", "pay converter"],
  about:
    "Convert pay between hourly, daily, weekly, monthly and yearly from your hours a week and weeks worked a year.",
  options: {
    defaults: { pay: 25, per: "hour", hours: 40, weeks: 52 },
    fields: [
      { key: "pay", label: "Pay", type: "number", min: 0 },
      {
        key: "per",
        label: "Per",
        type: "segmented",
        choices: Object.entries(PER).map(([k]) => [k, k[0]!.toUpperCase() + k.slice(1)]) as [string, string][],
      },
      { key: "hours", label: "Hours a week", type: "number", min: 1, max: 168, step: 0.5 },
      { key: "weeks", label: "Weeks a year", type: "number", min: 1, max: 52, step: 1 },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(PER, o.per)) throw new ToolError("Pick what the pay is per.");
    const pay = amount(o.pay, "Pay");
    const h = rate(o.hours, "Hours a week", 1, 168);
    const w = rate(o.weeks, "Weeks a year", 1, 52);
    const toYear = { hour: h.mul(w), day: w.mul(5), week: w, month: d(12), year: d(1) }[o.per as keyof typeof PER];
    const year = pay.mul(toYear);
    return {
      primary: { label: "a year", value: money(year) },
      rows: [
        ["A month", money(year.div(12))],
        ["A week", money(year.div(w))],
        ["A day", money(year.div(w).div(5))],
        ["An hour", money(year.div(w).div(h))],
      ],
    };
  },
  examples: [
    {
      name: "25 an hour, full time",
      input: null,
      expect: (o) => o.primary.value === "52,000.00" && row(o, "A month") === "4,333.33",
    },
    {
      name: "52,000 a year back to hourly",
      input: null,
      opts: { pay: 52000, per: "year" },
      expect: (o) => row(o, "An hour") === "25.00",
    },
    { name: "edge: 50 weeks", input: null, opts: { weeks: 50 }, expect: (o) => o.primary.value === "50,000.00" },
    { name: "invalid: 0 hours", input: null, opts: { hours: 0 }, error: "Hours a week" },
  ],
});
export default def;
