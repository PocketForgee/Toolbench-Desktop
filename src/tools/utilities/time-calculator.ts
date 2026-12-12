import { fmtSig, MINUS } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { expr: string };

/** "1:30:15", "45:00", "2h 30m", "90m", "1.5h" → seconds. */
export function toSeconds(t: string): number {
  const s = t.trim().toLowerCase();
  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(s)) {
    const p = s.split(":").map(Number);
    if (p.slice(1).some((x) => x >= 60)) throw new ToolError(`"${t}": minutes and seconds go up to 59.`);
    return p.length === 3 ? p[0]! * 3600 + p[1]! * 60 + p[2]! : p[0]! * 60 + p[1]!;
  }
  const re = /(\d+(?:\.\d+)?)\s*(d|h|m|s)/g;
  const unit = { d: 86400, h: 3600, m: 60, s: 1 } as const;
  let total = 0;
  let used = "";
  for (const m of s.matchAll(re)) {
    total += Number(m[1]) * unit[m[2] as keyof typeof unit];
    used += m[0];
  }
  if (!used || used.replace(/\s/g, "") !== s.replace(/\s/g, ""))
    throw new ToolError(`"${t.slice(0, 20)}" isn't a time. Use 1:30:00 or 1h 30m.`);
  return total;
}

export const hms = (sec: number) => {
  const neg = sec < 0;
  let s = Math.round(Math.abs(sec));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  return `${neg ? MINUS : ""}${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const def = calc<Opt>({
  id: "time-calculator",
  name: "Time Calculator",
  category: "Utilities",
  keywords: ["time calculator", "add times", "hours minutes", "sum durations", "subtract time", "hh:mm:ss"],
  about:
    "Adds and subtracts times like 1:30:00 + 45:20 − 2h 5m, and gives the total in h:mm:ss, hours, minutes and seconds.",
  options: {
    defaults: { expr: "1:30:00 + 45:20 - 10m" },
    fields: [
      { key: "expr", label: "Times with + and −", type: "text", multiline: true, placeholder: "1:30:00 + 45:20 - 10m" },
    ],
  },
  async run(_, { expr }) {
    const s = String(expr ?? "")
      .replace(/−/g, "-")
      .trim();
    if (!s) throw new ToolError("Enter times, like 1:30 + 45:20.");
    const terms = s
      .split(/(?=[+-])|\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    let total = 0;
    for (const t of terms) {
      const sign = t.startsWith("-") ? -1 : 1;
      const body = t.replace(/^[+-]\s*/, "");
      if (!body) throw new ToolError("A + or − has nothing after it.");
      total += sign * toSeconds(body);
    }
    if (Math.abs(total) > 1e12) throw new ToolError("That total is too large.");
    return {
      primary: { label: "total (h:mm:ss)", value: hms(total) },
      rows: [
        ["Hours", fmtSig(total / 3600)],
        ["Minutes", fmtSig(total / 60)],
        ["Seconds", fmtSig(total)],
        ["Days", fmtSig(total / 86400)],
      ],
    };
  },
  examples: [
    { name: "1:30:00 + 45:20 − 10m = 2:05:20", input: null, expect: (o) => o.primary.value === "2:05:20" },
    {
      name: "a list of lap times",
      input: null,
      opts: { expr: "4:05\n4:10\n3:58" },
      expect: (o) => o.primary.value === "0:12:13" && row(o, "Seconds") === "733",
    },
    {
      name: "edge: a negative total",
      input: null,
      opts: { expr: "10m - 1h" },
      expect: (o) => o.primary.value === "−0:50:00",
    },
    { name: "invalid: 1:75", input: null, opts: { expr: "1:75" }, error: "up to 59" },
  ],
});
export default def;
