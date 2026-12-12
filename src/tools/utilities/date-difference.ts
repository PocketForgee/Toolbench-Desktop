import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { DAY, longDate, parseDate, today, ymd, ymdText } from "../_lib/dates";

type Opt = { from: string; to: string; inclusive: boolean };

const def = calc<Opt>({
  id: "date-difference",
  name: "Date Difference",
  category: "Utilities",
  keywords: [
    "days between dates",
    "date difference",
    "how many days",
    "weeks between",
    "months between dates",
    "date duration",
  ],
  about: "Time between two dates in years, months and days, and in total days, weeks and months.",
  options: {
    defaults: { from: today(), to: `${new Date().getFullYear() + 1}-01-01`, inclusive: false },
    fields: [
      { key: "from", label: "From", type: "date" },
      { key: "to", label: "To", type: "date" },
      { key: "inclusive", label: "Count the end date too", type: "toggle" },
    ],
  },
  async run(_, { from, to, inclusive }) {
    let a = parseDate(from, "start date");
    let b = parseDate(to, "end date");
    const back = b < a;
    if (back) [a, b] = [b, a];
    const days = Math.round((b - a) / DAY) + (inclusive === true ? 1 : 0);
    if (days > 3_650_000) throw new ToolError("Pick dates within 10,000 years of each other.");
    const parts = ymd(a, b + (inclusive === true ? DAY : 0));
    return {
      primary: { label: back ? "between them (the end is before the start)" : "between them", value: ymdText(parts) },
      rows: [
        ["Days", days.toLocaleString("en-US")],
        ["Weeks", `${Math.floor(days / 7)} weeks ${days % 7} days`],
        ["Months (whole)", String(parts.y * 12 + parts.m)],
        ["From", longDate(a)],
        ["To", longDate(b)],
      ],
    };
  },
  examples: [
    {
      name: "2024-01-15 to 2026-12-12",
      input: null,
      opts: { from: "2024-01-15", to: "2026-12-12" },
      expect: (o) => o.primary.value === "2 years, 10 months, 27 days" && row(o, "Days") === "1,062",
    },
    {
      name: "a leap year has 366 days",
      input: null,
      opts: { from: "2028-01-01", to: "2029-01-01" },
      expect: (o) => row(o, "Days") === "366" && o.primary.value === "1 year",
    },
    {
      name: "edge: counting the end date",
      input: null,
      opts: { from: "2026-12-01", to: "2026-12-31", inclusive: true },
      expect: (o) => row(o, "Days") === "31" && o.primary.value === "1 month",
    },
    {
      name: "invalid: 30 February",
      input: null,
      opts: { from: "2026-02-30", to: "2026-03-01" },
      error: "doesn't exist",
    },
  ],
});
export default def;
