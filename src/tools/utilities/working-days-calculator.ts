import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { DAY, iso, parseDate, today } from "../_lib/dates";

type Opt = { from: string; to: string; weekend: string; holidays: string };

export const WEEKENDS: Record<string, number[]> = {
  "sat-sun": [0, 6],
  sun: [0],
  "fri-sat": [5, 6],
  "sun-2-4-sat": [0],
};

/** India's banks close on the 2nd and 4th Saturday: the n-th Saturday of the month for n = 2, 4. */
const nthSat = (t: number) => {
  const d = new Date(t);
  return d.getUTCDay() === 6 ? Math.ceil(d.getUTCDate() / 7) : 0;
};

export function countWorking(a: number, b: number, weekend: string, hol: Set<string>) {
  const off = WEEKENDS[weekend];
  if (!off) throw new ToolError("Pick a weekend.");
  let work = 0;
  let weekendDays = 0;
  let holidays = 0;
  for (let t = a; t <= b; t += DAY) {
    const wd = new Date(t).getUTCDay();
    if (off.includes(wd) || (weekend === "sun-2-4-sat" && [2, 4].includes(nthSat(t)))) weekendDays++;
    else if (hol.has(iso(t))) holidays++;
    else work++;
  }
  return { work, weekendDays, holidays };
}

export function holidaySet(text: unknown) {
  const s = new Set<string>();
  for (const p of String(text ?? "")
    .split(/[\s,;]+/)
    .filter(Boolean))
    s.add(iso(parseDate(p, `holiday (${p.slice(0, 12)})`)));
  return s;
}

const def = calc<Opt>({
  id: "working-days-calculator",
  name: "Working Days Calculator",
  category: "Utilities",
  keywords: ["working days", "business days", "weekdays between dates", "exclude weekends", "holidays", "workdays"],
  about: "Working days between two dates (both counted), skipping your weekend and any holidays you list.",
  options: {
    defaults: { from: today(), to: today(), weekend: "sat-sun", holidays: "" },
    fields: [
      { key: "from", label: "From", type: "date" },
      { key: "to", label: "To", type: "date" },
      {
        key: "weekend",
        label: "Weekend",
        type: "select",
        choices: [
          ["sat-sun", "Saturday and Sunday"],
          ["sun", "Sunday only"],
          ["fri-sat", "Friday and Saturday"],
          ["sun-2-4-sat", "Sunday, 2nd and 4th Saturday (Indian banks)"],
        ],
      },
      { key: "holidays", label: "Holidays", type: "text", multiline: true, placeholder: "2026-12-25, 2027-01-01" },
    ],
  },
  async run(_, { from, to, weekend, holidays }) {
    const a = parseDate(from, "start date");
    const b = parseDate(to, "end date");
    if (b < a) throw new ToolError("The end date is before the start date.");
    if ((b - a) / DAY > 36_600) throw new ToolError("Pick dates within 100 years.");
    const r = countWorking(a, b, weekend, holidaySet(holidays));
    return {
      primary: { label: "working days", value: r.work.toLocaleString("en-US") },
      rows: [
        ["Calendar days", (r.work + r.weekendDays + r.holidays).toLocaleString("en-US")],
        ["Weekend days", String(r.weekendDays)],
        ["Holidays on working days", String(r.holidays)],
      ],
    };
  },
  examples: [
    {
      name: "December 2026 has 23 weekdays",
      input: null,
      opts: { from: "2026-12-01", to: "2026-12-31" },
      expect: (o) => o.primary.value === "23",
    },
    {
      name: "less Christmas: 22",
      input: null,
      opts: { from: "2026-12-01", to: "2026-12-31", holidays: "2026-12-25" },
      expect: (o) => o.primary.value === "22" && row(o, "Holidays on working days") === "1",
    },
    {
      name: "edge: Indian bank weekend in Dec 2026 (Sat 12th and 26th off)",
      input: null,
      opts: { from: "2026-12-01", to: "2026-12-31", weekend: "sun-2-4-sat" },
      expect: (o) => o.primary.value === "25",
    },
    {
      name: "invalid: end before start",
      input: null,
      opts: { from: "2026-12-10", to: "2026-12-01" },
      error: "before the start",
    },
  ],
});
export default def;
