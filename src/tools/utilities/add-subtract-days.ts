import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { addMonths, DAY, iso, longDate, parseDate, today } from "../_lib/dates";
import { WEEKENDS } from "./working-days-calculator";

type Opt = { from: string; n: number; unit: string };

const def = calc<Opt>({
  id: "add-subtract-days",
  name: "Add / Subtract Days",
  category: "Utilities",
  keywords: [
    "add days to date",
    "date after days",
    "days from today",
    "subtract days",
    "business days later",
    "date calculator",
  ],
  about:
    "A date plus or minus days, weeks, months, years or working days (Monday to Friday). Use a negative number to go back.",
  options: {
    defaults: { from: today(), n: 90, unit: "d" },
    fields: [
      { key: "from", label: "Start date", type: "date" },
      { key: "n", label: "Add (negative to subtract)", type: "number", step: 1 },
      {
        key: "unit",
        label: "Unit",
        type: "segmented",
        choices: [
          ["d", "Days"],
          ["w", "Weeks"],
          ["m", "Months"],
          ["y", "Years"],
          ["bd", "Working days"],
        ],
      },
    ],
  },
  async run(_, { from, n, unit }) {
    const a = parseDate(from, "start date");
    if (!Number.isInteger(n) || Math.abs(n) > 1_000_000) throw new ToolError("Enter a whole number up to 1,000,000.");
    let t: number;
    if (unit === "d") t = a + n * DAY;
    else if (unit === "w") t = a + n * 7 * DAY;
    else if (unit === "m") t = addMonths(a, n);
    else if (unit === "y") t = addMonths(a, n * 12);
    else if (unit === "bd") {
      if (Math.abs(n) > 100_000) throw new ToolError("Enter up to 100,000 working days.");
      t = a;
      const off = WEEKENDS["sat-sun"]!;
      for (let left = Math.abs(n); left > 0;) {
        t += Math.sign(n) * DAY;
        if (!off.includes(new Date(t).getUTCDay())) left--;
      }
    } else throw new ToolError("Pick a unit.");
    if (new Date(t).getUTCFullYear() < 1 || new Date(t).getUTCFullYear() > 9999)
      throw new ToolError("That lands outside the years 1 to 9999.");
    return {
      primary: { label: "the date is", value: longDate(t) },
      rows: [
        ["ISO", iso(t)],
        ["Days from the start", Math.round((t - a) / DAY).toLocaleString("en-US")],
      ],
    };
  },
  examples: [
    {
      name: "90 days after 2026-12-12",
      input: null,
      opts: { from: "2026-12-12" },
      expect: (o) => o.primary.value === "Fri, 12 Mar 2027",
    },
    {
      name: "1 month after 31 Jan is 28 Feb",
      input: null,
      opts: { from: "2027-01-31", n: 1, unit: "m" },
      expect: (o) => row(o, "ISO") === "2027-02-28",
    },
    {
      name: "edge: 5 working days after a Friday",
      input: null,
      opts: { from: "2026-12-11", n: 5, unit: "bd" },
      expect: (o) => row(o, "ISO") === "2026-12-18",
    },
    { name: "invalid: half a day", input: null, opts: { from: "2026-12-12", n: 0.5 }, error: "whole number" },
  ],
});
export default def;
