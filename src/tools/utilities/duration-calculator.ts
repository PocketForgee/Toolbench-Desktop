import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { hms } from "./time-calculator";

type Opt = { start: string; end: string; brk: number };

export function clock(s: unknown, field: string) {
  const m = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(String(s ?? ""));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59 || Number(m[3] ?? 0) > 59)
    throw new ToolError(`Pick a ${field} time, like 09:30.`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
}

const def = calc<Opt>({
  id: "duration-calculator",
  name: "Duration Calculator",
  category: "Utilities",
  keywords: ["duration", "hours between times", "time difference", "shift length", "work hours", "overnight"],
  about: "Time between a start and an end clock time, past midnight too, less any break.",
  options: {
    defaults: { start: "09:15", end: "17:45", brk: 30 },
    fields: [
      { key: "start", label: "Start", type: "time" },
      { key: "end", label: "End", type: "time" },
      { key: "brk", label: "Break", type: "number", min: 0, unit: "minutes" },
    ],
  },
  async run(_, { start, end, brk }) {
    const a = clock(start, "start");
    const b = clock(end, "end");
    const br = Number.isFinite(brk) ? brk : 0;
    if (br < 0) throw new ToolError("The break can't be negative.");
    const over = b < a;
    const d = (over ? b + 86400 : b) - a - br * 60;
    if (d < 0) throw new ToolError("The break is longer than the time between start and end.");
    return {
      primary: { label: over ? "past midnight" : "duration", value: hms(d) },
      rows: [
        ["Decimal hours", fmtSig(d / 3600, 6)],
        ["Minutes", fmtSig(d / 60)],
      ],
    };
  },
  examples: [
    {
      name: "9:15 to 17:45 less 30 min = 8:00:00",
      input: null,
      expect: (o) => o.primary.value === "8:00:00" && row(o, "Decimal hours") === "8",
    },
    {
      name: "night shift 22:00 to 06:30",
      input: null,
      opts: { start: "22:00", end: "06:30", brk: 0 },
      expect: (o) => o.primary.value === "8:30:00" && o.primary.label === "past midnight",
    },
    {
      name: "edge: same time is 0",
      input: null,
      opts: { start: "10:00", end: "10:00", brk: 0 },
      expect: (o) => o.primary.value === "0:00:00",
    },
    {
      name: "invalid: break too long",
      input: null,
      opts: { start: "10:00", end: "10:20", brk: 30 },
      error: "break is longer",
    },
  ],
});
export default def;
