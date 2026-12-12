import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { clockIn, clockOut, minutesIn } from "../_lib/dates";

type Opt = { start: string; tasks: string; gap: number };

// Blocks follow one another from the start time with a fixed gap between them. Check: from 09:00 with 10-minute gaps,
// deep work 90, email 30, lunch 45, prep 1h → 09:00–10:30, 10:40–11:10, 11:20–12:05, 12:15–13:15.
const def = calc<Opt>({
  id: "time-blocker",
  name: "Time Blocker",
  category: "Productivity",
  keywords: ["time blocking", "day schedule", "plan my day", "timeboxing", "daily timetable", "task schedule"],
  about:
    "Turn a list of tasks and how long each takes into a timed plan for the day, with breaks between blocks. Copy it as CSV.",
  options: {
    defaults: { start: "09:00", tasks: "Deep work, 90\nEmail, 30\nLunch, 45\nMeeting prep, 1h", gap: 10 },
    fields: [
      { key: "start", label: "Start at", type: "time" },
      { key: "tasks", label: "Tasks: name, minutes (or 1h30)", type: "text", multiline: true },
      { key: "gap", label: "Break between blocks", type: "number", min: 0, max: 120, step: 5, unit: "min" },
    ],
  },
  async run(_, o) {
    let t = clockIn(o.start, "start time");
    const gap = num(o.gap, "Break", 0, 120);
    const rows: string[][] = [];
    let work = 0;
    for (const raw of String(o.tasks ?? "").split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const i = l.lastIndexOf(",");
      const mins = i > 0 ? minutesIn(l.slice(i + 1)) : null;
      if (mins === null || mins < 1 || mins > 1440)
        throw new ToolError(`Tasks: write each as "name, minutes" ("${l.slice(0, 30)}").`);
      if (rows.length) t += gap;
      rows.push([clockOut(t), clockOut(t + mins), l.slice(0, i).trim()]);
      t += mins;
      work += mins;
    }
    if (!rows.length) throw new ToolError("Add at least one task.");
    if (rows.length > 60) throw new ToolError("Up to 60 tasks.");
    return {
      primary: { label: "done by", value: clockOut(t) + (t >= 1440 ? " (next day)" : "") },
      rows: [
        ["Blocks", String(rows.length)],
        ["Task time", `${Math.floor(work / 60)} h ${work % 60} min`],
        ["Breaks", `${(rows.length - 1) * gap} min`],
      ],
      table: { caption: "Plan", head: ["Start", "End", "Task"], rows },
    };
  },
  examples: [
    {
      name: "four blocks from 09:00",
      input: null,
      expect: (o) =>
        o.primary.value === "13:15" &&
        o.table!.rows.map((r) => r[0]).join() === "09:00,10:40,11:20,12:15" &&
        row(o, "Task time") === "3 h 45 min",
    },
    { name: "no breaks", input: null, opts: { gap: 0 }, expect: (o) => o.primary.value === "12:45" },
    {
      name: "edge: past midnight",
      input: null,
      opts: { start: "22:00" },
      expect: (o) => o.primary.value === "02:15 (next day)",
    },
    { name: "invalid: no duration", input: null, opts: { tasks: "Email" }, error: "name, minutes" },
  ],
});
export default def;
