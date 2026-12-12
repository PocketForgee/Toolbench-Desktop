import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { DAY, parseDate, today, zoneOffset, zonedToUtc } from "../_lib/dates";

type Opt = { zones: string; date: string; from: number; to: number };

const hm = (ms: number, tz: string) => new Date(ms + zoneOffset(ms, tz) * 60000).toISOString().slice(11, 16);

// Steps through the first zone's day in half hours and marks who is inside working hours, using the device's time
// zone database (so daylight saving is right for the date). Check: 15 Dec 2026, Kolkata and London, 9–18 → 14:30–18:00
// in Kolkata (09:00–12:30 in London); adding New York leaves no hour for all three.
const def = calc<Opt>({
  id: "meeting-time-planner-multi-time-zone",
  name: "Meeting Time Planner (multi time zone)",
  category: "Productivity",
  keywords: [
    "meeting planner",
    "time zone meeting",
    "best time to meet",
    "world time overlap",
    "schedule across time zones",
    "working hours overlap",
  ],
  about:
    "Find the times that fall inside everyone's working hours across several time zones on a given date, with daylight saving handled.",
  options: {
    defaults: { zones: "Asia/Kolkata\nEurope/London\nAmerica/New_York", date: today(), from: 9, to: 18 },
    fields: [
      {
        key: "zones",
        label: "Time zones, one a line (first is yours)",
        type: "text",
        multiline: true,
        placeholder: "Asia/Kolkata",
      },
      { key: "date", label: "Date", type: "date" },
      { key: "from", label: "Working hours from", type: "number", min: 0, max: 23, step: 0.5, unit: "h" },
      { key: "to", label: "to", type: "number", min: 1, max: 24, step: 0.5, unit: "h" },
    ],
  },
  async run(_, o) {
    const zones = [
      ...new Set(
        String(o.zones ?? "")
          .split(/\n|,/)
          .map((z) => z.trim())
          .filter(Boolean),
      ),
    ];
    if (zones.length < 2) throw new ToolError("Add at least two time zones.");
    if (zones.length > 12) throw new ToolError("Up to 12 time zones.");
    const from = num(o.from, "From", 0, 23) * 60;
    const to = num(o.to, "To", 1, 24) * 60;
    if (to <= from) throw new ToolError("Working hours must end after they start.");
    const day = parseDate(o.date);
    const start = zonedToUtc(day, 0, zones[0]!);
    const end = zonedToUtc(day + DAY, 0, zones[0]!);
    const working = (ms: number, tz: string) => {
      const local = new Date(ms + zoneOffset(ms, tz) * 60000);
      const m = local.getUTCHours() * 60 + local.getUTCMinutes();
      const wd = local.getUTCDay();
      return wd !== 0 && wd !== 6 && m >= from && m + 30 <= to;
    };
    const slots: { at: number; ok: boolean[] }[] = [];
    for (let t = start; t < end; t += 30 * 60000) slots.push({ at: t, ok: zones.map((z) => working(t, z)) });
    const all = slots.filter((s) => s.ok.every(Boolean));
    const runs: [number, number][] = [];
    for (const s of all) {
      const last = runs.at(-1);
      if (last && last[1] === s.at) last[1] = s.at + 30 * 60000;
      else runs.push([s.at, s.at + 30 * 60000]);
    }
    const most = Math.max(...slots.map((s) => s.ok.filter(Boolean).length));
    return {
      primary: runs.length
        ? {
            label: `everyone free, ${zones[0]} time`,
            value: runs.map(([a, b]) => `${hm(a, zones[0]!)}–${hm(b, zones[0]!)}`).join(", "),
          }
        : { label: "everyone free", value: "No shared working hour" },
      rows: [
        ...(runs.length
          ? zones
              .slice(1)
              .map((z) => [z, runs.map(([a, b]) => `${hm(a, z)}–${hm(b, z)}`).join(", ")] as [string, string])
          : [["Best you can do", `${most} of ${zones.length} zones at once`] as [string, string]]),
      ],
      table: {
        caption: "Half hours with anyone at work (✓ inside working hours)",
        head: zones,
        rows: slots
          .filter((s) => s.ok.some(Boolean))
          .map((s) => zones.map((z, i) => `${hm(s.at, z)}${s.ok[i] ? " ✓" : ""}`)),
      },
      note: "Weekends count as non-working days in every zone.",
    };
  },
  examples: [
    {
      name: "Kolkata and London",
      input: null,
      opts: { zones: "Asia/Kolkata\nEurope/London", date: "2026-12-15" },
      expect: (o) => o.primary.value === "14:30–18:00" && row(o, "Europe/London") === "09:00–12:30",
    },
    {
      name: "three zones: no overlap",
      input: null,
      opts: { date: "2026-12-15" },
      expect: (o) =>
        o.primary.value === "No shared working hour" && row(o, "Best you can do") === "2 of 3 zones at once",
    },
    {
      name: "edge: daylight saving in July",
      input: null,
      opts: { zones: "Europe/London\nAmerica/New_York", date: "2026-07-15" },
      expect: (o) => o.primary.value === "14:00–18:00" && row(o, "America/New_York") === "09:00–13:00",
    },
    {
      name: "invalid: unknown zone",
      input: null,
      opts: { zones: "Asia/Kolkata\nMars/Base", date: "2026-12-15" },
      error: "isn't a time zone",
    },
  ],
});
export default def;
