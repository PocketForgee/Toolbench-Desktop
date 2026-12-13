import type { LogRecord } from "../../core/types";
import { logTool, s } from "../_lib/log";

/** "8:00, 14:30, 9pm" → minutes after midnight, sorted; null when a time can't be read. */
export function times(text: string) {
  const out: number[] = [];
  for (const t of text.split(/[,;\s]+(?![ap]m)/i).filter(Boolean)) {
    const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(t.trim());
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const ap = m[3]?.toLowerCase();
    if (ap && (h < 1 || h > 12)) return null;
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (h > 23 || min > 59) return null;
    out.push(h * 60 + min);
  }
  return out.length ? out.sort((a, b) => a - b) : null;
}

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Today's doses in time order, for medicines whose course covers today. */
export function today(recs: LogRecord[], now: number): [string, string][] {
  const d0 = new Date(now);
  d0.setHours(0, 0, 0, 0);
  const out: [number, string][] = [];
  for (const r of recs) {
    const start = new Date(r.at);
    start.setHours(0, 0, 0, 0);
    const days = Number(r.data.days) || 0;
    if (start > d0) continue;
    // Whole days since the start, counted by calendar date so a clock change doesn't shift it.
    const since = Math.round((d0.getTime() - start.getTime()) / 86400000);
    if (days && since >= days) continue;
    for (const t of times(s(r, "times")) ?? [])
      out.push([t, `${s(r, "name")}${s(r, "dose") ? ` ${s(r, "dose")}` : ""}`]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(([t, x]) => [hm(t), x]);
}

const def = logTool({
  id: "medicine-schedule-planner",
  name: "Medicine Schedule Planner",
  category: "Health",
  keywords: [
    "medicine schedule",
    "pill planner",
    "medication timetable",
    "dose times",
    "tablet schedule",
    "prescription schedule",
  ],
  about:
    "Add each medicine with its dose, times of day and how many days to take it, starting from the date you pick. See today's doses in order, and export the schedule as CSV.",
  log: {
    noun: "medicine",
    note: "Kept on this device only. Follow your prescription; this only lays out the times you enter.",
    fields: [
      { key: "name", label: "Medicine", type: "text", required: true, placeholder: "Paracetamol" },
      { key: "dose", label: "Dose", type: "text", placeholder: "500 mg, 1 tablet" },
      { key: "times", label: "Times", type: "text", required: true, placeholder: "8:00, 14:00, 21:00" },
      { key: "days", label: "Days to take it (blank: ongoing)", type: "number", min: 1, max: 3650 },
      {
        key: "food",
        label: "Food",
        type: "select",
        choices: [
          ["before", "Before food"],
          ["with", "With food"],
          ["after", "After food"],
          ["any", "Doesn't matter"],
        ],
      },
    ],
    line: (r) =>
      `${s(r, "name")}${s(r, "dose") ? ` · ${s(r, "dose")}` : ""} · ${s(r, "times")}${r.data.days ? ` · ${String(r.data.days)} days` : ""}`,
    flag: (r) => (times(s(r, "times")) ? null : "Times not understood"),
    summary(recs, now) {
      const t = today(recs, now);
      return t.length ? t : [["Today", "No doses"]];
    },
  },
});
export default def;
