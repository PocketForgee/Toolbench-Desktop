import type { LogRecord } from "../../core/types";
import { logTool, n, s } from "../_lib/log";

/** Each goal's latest check-in (names match ignoring case), most recently checked first. */
export function latest(recs: LogRecord[]) {
  const m = new Map<string, LogRecord>();
  for (const r of [...recs].sort((a, b) => a.at - b.at || a.id - b.id)) m.set(s(r, "goal").trim().toLowerCase(), r);
  m.delete("");
  return [...m.values()].sort((a, b) => b.at - a.at);
}

const def = logTool({
  id: "goal-and-okr-tracker",
  name: "Goal & OKR Tracker",
  category: "Productivity",
  keywords: [
    "goal tracker",
    "okr tracker",
    "objectives and key results",
    "progress check-in",
    "quarterly goals",
    "key result",
  ],
  about:
    "Check in on each goal or key result with its progress and confidence. See where every goal stands, charted over time, and which are at risk.",
  log: {
    noun: "check-in",
    fields: [
      {
        key: "goal",
        label: "Goal or key result",
        type: "text",
        required: true,
        placeholder: "Run 100 km this quarter",
      },
      { key: "pct", label: "Progress", type: "number", unit: "%", min: 0, max: 100, required: true },
      {
        key: "conf",
        label: "Confidence",
        type: "select",
        choices: [
          ["on", "On track"],
          ["risk", "At risk"],
          ["off", "Off track"],
        ],
      },
      { key: "note", label: "Note", type: "text" },
    ],
    chart: { keys: ["pct"], unit: "%" },
    line: (r) => `${s(r, "goal")} · ${n(r, "pct")}%`,
    flag: (r) => (s(r, "conf") === "off" ? "Off track" : s(r, "conf") === "risk" ? "At risk" : null),
    summary(recs) {
      const l = latest(recs);
      const done = l.filter((r) => n(r, "pct") >= 100).length;
      const avg = l.length ? Math.round(l.reduce((a, r) => a + n(r, "pct"), 0) / l.length) : 0;
      return [
        ["Goals", `${l.length} (${done} done)`],
        ["Average progress", `${avg}%`],
        ...l.slice(0, 6).map((r): [string, string] => [s(r, "goal"), `${n(r, "pct")}%`]),
      ];
    },
  },
});
export default def;
