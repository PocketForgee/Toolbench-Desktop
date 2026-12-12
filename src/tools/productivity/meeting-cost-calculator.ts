import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { people: number; pay: number; per: string; minutes: number; perWeek: number };

// Cost = people × hourly pay × hours; annual salary ÷ 2,080 working hours (40 × 52). Checks: 8 people at 50 an hour
// for 60 minutes → 400.00, 6.67 a minute; weekly → 20,800.00 a year; 104,000 a year = 50 an hour.
const def = calc<Opt>({
  id: "meeting-cost-calculator",
  name: "Meeting Cost Calculator",
  category: "Productivity",
  keywords: [
    "meeting cost",
    "cost of a meeting",
    "meeting calculator",
    "salary cost of meetings",
    "recurring meeting cost",
    "meeting roi",
  ],
  about: "What a meeting costs in people's time: per meeting, per minute and per year if it repeats.",
  options: {
    defaults: { people: 8, pay: 50, per: "hour", minutes: 60, perWeek: 1 },
    fields: [
      { key: "people", label: "People", type: "number", min: 1, max: 10000, step: 1 },
      { key: "pay", label: "Average pay", type: "number", min: 0, max: 1e9 },
      {
        key: "per",
        label: "Pay is",
        type: "segmented",
        choices: [
          ["hour", "Per hour"],
          ["year", "Per year"],
        ],
      },
      { key: "minutes", label: "Length", type: "number", min: 1, max: 1440, step: 5, unit: "min" },
      { key: "perWeek", label: "Times a week (0 = one-off)", type: "number", min: 0, max: 50, step: 1 },
    ],
  },
  async run(_, o) {
    const hourly = num(o.pay, "Pay", 0, 1e9) / (o.per === "year" ? 2080 : 1);
    const perMin = (num(o.people, "People", 1, 10000) * hourly) / 60;
    const one = perMin * num(o.minutes, "Length", 1, 1440);
    const weekly = num(o.perWeek, "Times a week", 0, 50);
    return {
      primary: { label: "per meeting", value: money(one) },
      rows: [
        ["Per minute", money(perMin)],
        ["Hourly pay used", money(hourly)],
        ...(weekly
          ? ([
              ["Per year", money(one * weekly * 52)],
              ["People-hours a year", Math.round((o.people * o.minutes * weekly * 52) / 60).toLocaleString("en-US")],
            ] as [string, string][])
          : []),
      ],
      note: "Pay only: add about 30% for benefits and overheads to get the full cost.",
    };
  },
  examples: [
    {
      name: "8 people, 1 hour, weekly",
      input: null,
      expect: (o) =>
        o.primary.value === "400.00" && row(o, "Per minute") === "6.67" && row(o, "Per year") === "20,800.00",
    },
    {
      name: "annual salary",
      input: null,
      opts: { pay: 104000, per: "year" },
      expect: (o) => row(o, "Hourly pay used") === "50.00",
    },
    { name: "edge: one-off", input: null, opts: { perWeek: 0 }, expect: (o) => row(o, "Per year") === undefined },
    { name: "invalid: 0 people", input: null, opts: { people: 0 }, error: "People" },
  ],
});
export default def;
