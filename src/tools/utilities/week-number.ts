import { calc, num, row } from "../_lib/calc";
import { DAY, longDate, parseDate, today } from "../_lib/dates";

type Opt = { mode: string; date: string; year: number; week: number };

/** ISO 8601 week: weeks start Monday; week 1 holds the year's first Thursday. */
export function isoWeek(t: number) {
  const wd = (new Date(t).getUTCDay() + 6) % 7; // Monday 0
  const thu = t + (3 - wd) * DAY;
  const y = new Date(thu).getUTCFullYear();
  return { year: y, week: 1 + Math.floor((thu - Date.UTC(y, 0, 1)) / DAY / 7), day: wd + 1 };
}
/** Monday of ISO week `w` of year `y`. */
const mondayOf = (y: number, w: number) => {
  const jan4 = Date.UTC(y, 0, 4);
  return jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY + (w - 1) * 7 * DAY;
};
const weeksIn = (y: number) => isoWeek(Date.UTC(y, 11, 28)).week;

// Checks: 12 Dec 2026 → 2026-W50-6; 1 Jan 2027 (a Friday) belongs to 2026-W53; week 1 of 2026 starts Mon 29 Dec 2025.
const def = calc<Opt>({
  id: "week-number",
  name: "Week Number",
  category: "Utilities",
  keywords: ["week number", "iso week", "what week is it", "calendar week", "kw number", "week of year"],
  about:
    "The ISO week number of any date (as used in Europe and business planning), the US-style week, day of the year, and the dates of any week.",
  options: {
    defaults: { mode: "date", date: today(), year: new Date().getFullYear(), week: 1 },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["date", "Week of a date"],
          ["week", "Dates of a week"],
        ],
      },
      { key: "date", label: "Date", type: "date", when: (o) => o.mode !== "week" },
      { key: "year", label: "Year", type: "number", min: 1, max: 9999, step: 1, when: (o) => o.mode === "week" },
      { key: "week", label: "Week", type: "number", min: 1, max: 53, step: 1, when: (o) => o.mode === "week" },
    ],
  },
  async run(_, o) {
    if (o.mode === "week") {
      const y = num(o.year, "Year", 1, 9999);
      const max = weeksIn(y);
      const w = num(o.week, "Week", 1, max);
      const mon = mondayOf(y, w);
      return {
        primary: { label: `ISO week ${w} of ${y}`, value: `${longDate(mon)} to ${longDate(mon + 6 * DAY)}` },
        rows: [["Weeks in " + y, String(max)]],
        table: {
          caption: "Days",
          head: ["Day", "Date"],
          rows: Array.from({ length: 7 }, (_, i) => [
            `${y}-W${String(w).padStart(2, "0")}-${i + 1}`,
            longDate(mon + i * DAY),
          ]),
        },
      };
    }
    const t = parseDate(o.date);
    const k = isoWeek(t);
    const y = new Date(t).getUTCFullYear();
    const doy = Math.round((t - Date.UTC(y, 0, 1)) / DAY) + 1;
    const len = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / DAY;
    const us = Math.floor((doy - 1 + new Date(Date.UTC(y, 0, 1)).getUTCDay()) / 7) + 1;
    return {
      primary: { label: "ISO week", value: `${k.week}` },
      rows: [
        ["ISO week date", `${k.year}-W${String(k.week).padStart(2, "0")}-${k.day}`],
        ["US week (Sunday start, week 1 holds 1 Jan)", String(us)],
        ["Day of the year", `${doy} of ${len}`],
        ["Days left in the year", String(len - doy)],
        [`Weeks in ${k.year}`, String(weeksIn(k.year))],
      ],
    };
  },
  examples: [
    {
      name: "12 Dec 2026",
      input: null,
      opts: { date: "2026-12-12" },
      expect: (o) =>
        o.primary.value === "50" &&
        row(o, "ISO week date") === "2026-W50-6" &&
        row(o, "Day of the year") === "346 of 365",
    },
    {
      name: "edge: 1 Jan 2027 is in 2026's week 53",
      input: null,
      opts: { date: "2027-01-01" },
      expect: (o) => row(o, "ISO week date") === "2026-W53-5",
    },
    {
      name: "dates of 2026 week 1",
      input: null,
      opts: { mode: "week", year: 2026, week: 1 },
      expect: (o) => o.primary.value === "Mon, 29 Dec 2025 to Sun, 4 Jan 2026",
    },
    { name: "invalid: week 53 of 2027", input: null, opts: { mode: "week", year: 2027, week: 53 }, error: "Week" },
  ],
});
export default def;
