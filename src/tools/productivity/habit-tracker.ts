import { ToolError, type ToolDef } from "../../core/types";
import type { SeriesSummary, TrackerInput } from "../../templates/Tracker";

const prevDay = (d: string) => {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
};

/** Current streak counts back from today, or from yesterday when today isn't ticked yet. */
export function summarize({ series, entries, today }: TrackerInput): SeriesSummary[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || isNaN(Date.parse(today))) throw new ToolError("Today's date is not valid.");
  return series.map((s) => {
    const days = new Set(entries.filter((e) => e.series === s.id && e.value > 0).map((e) => e.day));
    let d = days.has(today) ? today : prevDay(today);
    let streak = 0;
    while (days.has(d)) {
      streak++;
      d = prevDay(d);
    }
    let best = 0;
    for (const day of days) {
      if (days.has(prevDay(day))) continue; // only start counting at the first day of a run
      let n = 0,
        x = day;
      while (days.has(x)) {
        n++;
        const t = new Date(x + "T12:00:00Z");
        t.setUTCDate(t.getUTCDate() + 1);
        x = t.toISOString().slice(0, 10);
      }
      best = Math.max(best, n);
    }
    return { id: s.id, streak, best, total: days.size };
  });
}

const def: ToolDef<TrackerInput, SeriesSummary[]> = {
  id: "habit-tracker",
  name: "Habit Tracker",
  category: "Productivity",
  template: "tracker",
  keywords: ["habit", "streak", "daily", "routine", "goal", "tick", "check in"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about: "Tick off habits each day and keep your streaks. Kept on this phone.",
  tracker: { kind: "check", series: "habit", add: "Add a habit", days: 90 },
  async run(input) {
    return summarize(input);
  },
  examples: [
    {
      name: "streak runs back from today",
      input: {
        series: [{ id: 1, name: "Read" }],
        entries: ["2026-12-10", "2026-12-11", "2026-12-12"].map((day) => ({ series: 1, day, value: 1 })),
        today: "2026-12-12",
      },
      expect: [{ id: 1, streak: 3, best: 3, total: 3 }],
    },
    {
      name: "edge: today not ticked yet keeps yesterday's streak; best across a month end",
      input: {
        series: [{ id: 1, name: "Run" }],
        entries: ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-10", "2026-12-11"].map((day) => ({
          series: 1,
          day,
          value: 1,
        })),
        today: "2026-12-12",
      },
      expect: [{ id: 1, streak: 2, best: 4, total: 6 }],
    },
    { name: "edge: no habits", input: { series: [], entries: [], today: "2026-12-12" }, expect: [] },
  ],
};
export default def;
