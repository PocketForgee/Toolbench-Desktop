import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { DAY, iso, longDate, parseDate, today } from "../_lib/dates";

type Opt = { stays: string; on: string; plan: string };

/** "2026-01-10 to 2026-02-05" lines → day numbers present (entry and exit days both count). */
export function stayDays(text: string) {
  const days = new Set<number>();
  for (const raw of String(text ?? "").split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(\S+)\s*(?:to|–|-{1,2}|→)\s*(\S+)$/.exec(l);
    if (!m) throw new ToolError(`Stays: write each as "2026-01-10 to 2026-02-05" ("${l.slice(0, 30)}").`);
    const a = parseDate(m[1], "entry date");
    const b = parseDate(m[2], "exit date");
    if (b < a) throw new ToolError(`Exit is before entry ("${l.slice(0, 30)}").`);
    if ((b - a) / DAY > 3650) throw new ToolError("A stay can't be longer than 10 years.");
    for (let t = a; t <= b; t += DAY) days.add(t / DAY);
  }
  return days;
}
const used = (days: Set<number>, d: number) => {
  let n = 0;
  for (let x = d - 179; x <= d; x++) if (days.has(x)) n++;
  return n;
};

// Schengen Borders Code art. 6: at most 90 days in any 180-day period, counting the day of entry and exit; on a given
// day look back over it and the 179 days before. Check: 10 Jan–5 Feb (27 days) and 1 Mar–15 Apr (46 days) → on
// 1 May 2026, 73 used, 17 left; entering 1 May you can stay until 17 May.
const def = calc<Opt>({
  id: "schengen-90-180-day-counter",
  name: "Schengen 90/180 Day Counter",
  category: "Travel",
  keywords: [
    "schengen calculator",
    "90 180 rule",
    "schengen days left",
    "europe visa days",
    "short stay calculator",
    "days in schengen",
  ],
  about:
    "Count your days in the Schengen area under the 90/180-day rule: days used on any date, days left, and how long a planned trip can last.",
  options: {
    defaults: { stays: "2026-01-10 to 2026-02-05\n2026-03-01 to 2026-04-15", on: today(), plan: "" },
    fields: [
      { key: "stays", label: "Past and booked stays: entry to exit", type: "text", multiline: true },
      { key: "on", label: "Check on", type: "date" },
      { key: "plan", label: "Planned entry (optional)", type: "date" },
    ],
  },
  async run(_, o) {
    const days = stayDays(o.stays);
    const on = parseDate(o.on, "check date") / DAY;
    const u = used(days, on);
    const rows: [string, string][] = [
      ["Window", `${longDate((on - 179) * DAY)} to ${longDate(on * DAY)}`],
      ["Days left", String(Math.max(0, 90 - u))],
    ];
    if (u > 90) rows.push(["Overstay", `${u - 90} days over the limit`]);
    if (String(o.plan ?? "").trim()) {
      const start = parseDate(o.plan, "planned entry") / DAY;
      const all = new Set(days);
      let last = start - 1;
      for (let d = start; d < start + 365; d++) {
        all.add(d);
        if (used(all, d) > 90) break;
        last = d;
      }
      rows.push([
        "Planned trip can last until",
        last < start ? "you can't enter yet: the window is full" : `${longDate(last * DAY)} (${last - start + 1} days)`,
      ]);
    } else {
      let d = on + 1;
      while (d < on + 400 && used(days, d) >= 90) d++;
      if (u >= 90) rows.push(["Next day you can enter", longDate(d * DAY)]);
    }
    return {
      primary: { label: "days used of 90", value: String(u) },
      rows,
      note: `Counted on ${iso(on * DAY)}. Ireland and Cyprus have their own rules; always check with the border authority.`,
    };
  },
  examples: [
    {
      name: "on 1 May 2026",
      input: null,
      opts: { on: "2026-05-01" },
      expect: (o) => o.primary.value === "73" && row(o, "Days left") === "17",
    },
    {
      name: "planned trip from 1 May",
      input: null,
      opts: { on: "2026-05-01", plan: "2026-05-01" },
      expect: (o) => row(o, "Planned trip can last until") === "Sun, 17 May 2026 (17 days)",
    },
    {
      name: "edge: old stays drop out",
      input: null,
      opts: { on: "2026-10-13" },
      expect: (o) => o.primary.value === "0" && row(o, "Days left") === "90",
    },
    {
      name: "invalid: exit before entry",
      input: null,
      opts: { stays: "2026-02-05 to 2026-01-10", on: "2026-05-01" },
      error: "Exit is before entry",
    },
  ],
});
export default def;
