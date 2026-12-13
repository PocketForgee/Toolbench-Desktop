import type { LogRecord } from "../../core/types";
import { logTool } from "../_lib/log";

const DAY = 86400000;

/** Cycle lengths between logged starts, leaving out gaps that are surely a missed log (over 60 days) or a slip (under 15). */
export function cycles(recs: LogRecord[]) {
  const starts = [...new Set(recs.map((r) => Math.round(r.at / DAY)))].sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    const d = starts[i]! - starts[i - 1]!;
    if (d >= 15 && d <= 60) out.push(d);
  }
  return out;
}

const def = logTool({
  id: "period-tracker-local",
  name: "Period Tracker (local)",
  category: "Health",
  keywords: [
    "period tracker",
    "menstrual cycle",
    "cycle length",
    "next period",
    "period calendar",
    "private period app",
  ],
  about:
    "Log the day each period starts. See your average cycle length and when the next one is likely to start. Nothing leaves this device, and there's no account.",
  log: {
    noun: "period start",
    note: "Kept on this device only. Predictions come from your own last six cycles and get better with more of them; they're not birth control.",
    fields: [
      {
        key: "flow",
        label: "Flow",
        type: "select",
        choices: [
          ["spotting", "Spotting"],
          ["light", "Light"],
          ["medium", "Medium"],
          ["heavy", "Heavy"],
        ],
      },
      { key: "days", label: "Days it lasted", type: "number", min: 1, max: 15 },
      { key: "note", label: "Symptoms or notes", type: "text" },
    ],
    summary(recs, now) {
      const last = Math.max(...recs.map((r) => r.at));
      const recent = cycles(recs).slice(-6);
      if (!recent.length)
        return [
          ["Last start", new Date(last).toLocaleDateString()],
          ["Next start", "Log two periods to see a prediction"],
        ];
      const avg = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
      const next = last + avg * DAY;
      const inDays = Math.round((next - now) / DAY);
      return [
        ["Average cycle", `${avg} days (last ${recent.length})`],
        ["Shortest to longest", `${Math.min(...recent)}–${Math.max(...recent)} days`],
        [
          "Next start, about",
          `${new Date(next).toLocaleDateString()} (${inDays >= 0 ? `in ${inDays} days` : `${-inDays} days ago`})`,
        ],
      ];
    },
  },
});
export default def;
