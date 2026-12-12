import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { DAY, daysIn, hhmm, parseOffset } from "../_lib/dates";
import { illumination, phasesBetween } from "../_lib/astro";

type Opt = { month: string; offset: string };

const NAMES = ["New moon", "First quarter", "Full moon", "Last quarter"];
const MON = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const name = (lit: number, waxing: boolean) =>
  lit < 0.03
    ? "New moon"
    : lit > 0.97
      ? "Full moon"
      : waxing
        ? lit < 0.5
          ? "Waxing crescent"
          : "Waxing gibbous"
        : lit < 0.5
          ? "Waning crescent"
          : "Waning gibbous";

// Exact phase times by Meeus's method (Astronomical Algorithms ch. 49, about a minute's accuracy; tested on his
// example 49.a and 2026's eclipses), lit fraction each day at local noon (ch. 48). Check: January 2026 → full moon
// 3 Jan 10:03 UTC, new moon 18 Jan 19:52 UTC.
const def = calc<Opt>({
  id: "moon-phase-calendar",
  name: "Moon Phase Calendar",
  category: "Travel",
  keywords: ["moon phase", "lunar calendar", "full moon dates", "new moon", "moon calendar", "amavasya purnima"],
  about:
    "A month's moon phases: the exact times of new, first quarter, full and last quarter moon in your time zone, and how much of the Moon is lit each day.",
  options: {
    defaults: { month: new Date().toISOString().slice(0, 7), offset: "+05:30" },
    fields: [
      { key: "month", label: "Month", type: "text", placeholder: "2026-12" },
      { key: "offset", label: "Local time, UTC offset", type: "text", placeholder: "+05:30" },
    ],
  },
  async run(_, o) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(o.month ?? "").trim());
    if (!m || +m[2]! < 1 || +m[2]! > 12 || +m[1]! < 1900 || +m[1]! > 2100)
      throw new ToolError("Write the month as YYYY-MM, between 1900 and 2100.");
    const y = +m[1]!;
    const m0 = +m[2]! - 1;
    const off = parseOffset(o.offset);
    const start = Date.UTC(y, m0, 1) - off * 60000;
    const n = daysIn(y, m0);
    const events = phasesBetween(start, start + n * DAY);
    const fmt = (ms: number) => `${new Date(ms + off * 60000).getUTCDate()} ${MON[m0]!.slice(0, 3)} ${hhmm(ms, off)}`;
    const rows: string[][] = [];
    for (let d = 1; d <= n; d++) {
      const dayStart = start + (d - 1) * DAY;
      const ev = events.find((e) => e.at >= dayStart && e.at < dayStart + DAY);
      const il = illumination(dayStart + DAY / 2);
      rows.push([
        String(d),
        ev ? `${NAMES[ev.type]} at ${hhmm(ev.at, off)}` : name(il.lit, il.waxing),
        `${Math.round(il.lit * 100)}%`,
      ]);
    }
    const full = events.filter((e) => e.type === 2);
    return {
      primary: {
        label: full.length > 1 ? "full moons (a blue moon month)" : "full moon",
        value: full.map((e) => fmt(e.at)).join(" and ") || "none this month",
      },
      rows: events.map((e) => [NAMES[e.type]!, fmt(e.at)] as [string, string]),
      table: { caption: `${MON[m0]} ${y}`, head: ["Day", "Moon", "Lit"], rows },
    };
  },
  examples: [
    {
      name: "January 2026 in UTC",
      input: null,
      opts: { month: "2026-01", offset: "0" },
      expect: (o) => o.primary.value === "3 Jan 10:03" && row(o, "New moon") === "18 Jan 19:52",
    },
    {
      name: "May 2026 has a blue moon",
      input: null,
      opts: { month: "2026-05", offset: "0" },
      expect: (o) => o.primary.label.includes("blue moon"),
    },
    {
      name: "edge: daily table",
      input: null,
      opts: { month: "2026-02", offset: "0" },
      expect: (o) => o.table!.rows.length === 28 && o.table!.rows[16]![1]!.startsWith("New moon at"),
    },
    { name: "invalid: month 13", input: null, opts: { month: "2026-13" }, error: "YYYY-MM" },
  ],
});
export default def;
