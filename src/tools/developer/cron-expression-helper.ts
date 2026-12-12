import { ToolError, type ToolDef } from "../../core/types";

type Opt = { from: string };

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DAYS = "sun mon tue wed thu fri sat".split(" ");
const DAY_NAMES = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const MONTH_NAMES = "January February March April May June July August September October November December".split(" ");
const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

type Field = { name: string; min: number; max: number; names?: string[] };
const FIELDS: Field[] = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: MONTHS },
  { name: "day of week", min: 0, max: 7, names: DAYS },
];

type Parsed = { values: number[]; star: boolean; raw: string };

function field(src: string, f: Field): Parsed {
  if (/[LW#]/i.test(src)) throw new ToolError(`“${src}” uses L, W or # from Quartz; standard cron doesn't have them.`);
  const num = (s: string) => {
    const i = f.names?.indexOf(s.toLowerCase()) ?? -1;
    const n = i >= 0 ? i + (f.name === "month" ? 1 : 0) : /^\d+$/.test(s) ? Number(s) : NaN;
    if (!(n >= f.min && n <= f.max))
      throw new ToolError(
        `${f.name}: “${s}” must be ${f.min}–${f.max}${f.names ? " or a name like " + f.names[1]!.toUpperCase() : ""}.`,
      );
    return n;
  };
  const set = new Set<number>();
  for (const part of src.split(",")) {
    const m = /^(\*|\?|[\da-z]+(?:-[\da-z]+)?)(?:\/(\d+))?$/i.exec(part);
    if (!m) throw new ToolError(`${f.name}: “${part}” isn't valid.`);
    const step = m[2] === undefined ? 1 : Number(m[2]);
    if (step < 1) throw new ToolError(`${f.name}: a step must be 1 or more.`);
    let lo: number, hi: number;
    if (m[1] === "*" || m[1] === "?") [lo, hi] = [f.min, f.name === "day of week" ? 6 : f.max];
    else if (m[1]!.includes("-")) {
      const [a, b] = m[1]!.split("-");
      [lo, hi] = [num(a!), num(b!)];
      if (lo > hi) throw new ToolError(`${f.name}: the range ${part} runs backwards.`);
    } else [lo, hi] = m[2] === undefined ? [num(m[1]!), num(m[1]!)] : [num(m[1]!), f.max];
    for (let v = lo; v <= hi; v += step) set.add(f.name === "day of week" && v === 7 ? 0 : v);
  }
  return { values: [...set].sort((a, b) => a - b), star: src === "*" || src === "?", raw: src };
}

const two = (n: number) => String(n).padStart(2, "0");
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** Consecutive runs as "a to b". */
function runs(vs: number[], name: (n: number) => string) {
  const out: string[] = [];
  for (let i = 0; i < vs.length;) {
    let j = i;
    while (j + 1 < vs.length && vs[j + 1] === vs[j]! + 1) j++;
    out.push(
      j - i >= 2 ? `${name(vs[i]!)} to ${name(vs[j]!)}` : j > i ? `${name(vs[i]!)}, ${name(vs[j]!)}` : name(vs[i]!),
    );
    i = j + 1;
  }
  return list(out.flatMap((s) => s.split(", ")));
}
const stepOf = (p: Parsed) => /^\*\/(\d+)$/.exec(p.raw)?.[1];

function describe([mi, h, dom, mon, dow]: Parsed[]) {
  let time: string;
  if (mi!.values.length === 1 && h!.values.length <= 6 && !h!.star)
    time = `At ${list(h!.values.map((x) => `${two(x)}:${two(mi!.values[0]!)}`))}`;
  else {
    const m = mi!.star
      ? "Every minute"
      : stepOf(mi!)
        ? `Every ${stepOf(mi!)} minutes`
        : mi!.values.length === 1
          ? mi!.values[0] === 0
            ? "On the hour"
            : `At minute ${mi!.values[0]}`
          : `At minutes ${runs(mi!.values, String)}`;
    const hours = h!.star
      ? mi!.values.length === 1 && !mi!.star
        ? ", every hour"
        : ""
      : stepOf(h!)
        ? `, every ${stepOf(h!)} hours`
        : `, from ${two(h!.values[0]!)}:00 to ${two(h!.values.at(-1)!)}:59${h!.values.length !== h!.values.at(-1)! - h!.values[0]! + 1 ? ` (hours ${runs(h!.values, String)})` : ""}`;
    time = m + hours;
  }
  const days: string[] = [];
  const dowText = dow!.star ? "" : `on ${runs(dow!.values, (d) => DAY_NAMES[d]!)}`;
  const domText = dom!.star
    ? ""
    : `on day${dom!.values.length > 1 ? "s" : ""} ${runs(dom!.values, String)} of the month`;
  if (domText && dowText) days.push(`${domText} or ${dowText}`);
  else if (domText || dowText) days.push(domText || dowText);
  if (!mon!.star) days.push(`in ${runs(mon!.values, (m) => MONTH_NAMES[m - 1]!)}`);
  return [time, ...days].join(", ");
}

function next(p: Parsed[], from: Date, n: number): Date[] {
  const [mi, h, dom, mon, dow] = p as [Parsed, Parsed, Parsed, Parsed, Parsed];
  const out: Date[] = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let day = 0; day < 366 * 8 && out.length < n; day++, d.setDate(d.getDate() + 1)) {
    if (!mon.values.includes(d.getMonth() + 1)) continue;
    const domOk = dom.values.includes(d.getDate()),
      dowOk = dow.values.includes(d.getDay());
    // Vixie cron: when both day fields are restricted, either one matching is enough.
    if (!(dom.star || dow.star ? domOk && dowOk : domOk || dowOk)) continue;
    for (const hh of h.values)
      for (const mm of mi.values) {
        const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm);
        if (t > from && t.getHours() === hh && out.length < n) out.push(t);
      }
  }
  return out;
}

const show = (t: Date) =>
  `${DAY_NAMES[t.getDay()]!.slice(0, 3)} ${t.getDate()} ${MONTH_NAMES[t.getMonth()]!.slice(0, 3)} ${t.getFullYear()}, ${two(t.getHours())}:${two(t.getMinutes())}`;

const def: ToolDef<string, string, Opt> = {
  id: "cron-expression-helper",
  name: "Cron Expression Helper",
  category: "Developer",
  template: "text",
  keywords: ["cron", "crontab", "cron expression", "cron schedule", "next run", "cron to english"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Reads a cron schedule (*/15 9-17 * * MON-FRI or @daily) in plain words and lists its next 5 runs in this device's time. Standard 5-field cron, as crontab and most CI systems use.",
  options: {
    defaults: { from: "" },
    fields: [{ key: "from", label: "Count runs from (blank: now)", type: "text", placeholder: "2026-12-12 08:00" }],
  },
  async run(text, o) {
    let src = text.trim();
    if (!src) return "";
    if (src.toLowerCase() === "@reboot") return "Once, when the machine starts.";
    src = Object.hasOwn(MACROS, src.toLowerCase()) ? MACROS[src.toLowerCase()]! : src;
    const parts = src.split(/\s+/);
    if (parts.length !== 5)
      throw new ToolError(`Cron needs 5 fields (minute hour day month weekday); this has ${parts.length}.`);
    const p = parts.map((s, i) => field(s, FIELDS[i]!));
    let from = new Date();
    if (typeof o.from === "string" && o.from.trim()) {
      from = new Date(o.from.trim().replace(" ", "T"));
      if (isNaN(from.getTime())) throw new ToolError("The start time isn't a date like 2026-12-12 08:00.");
    }
    const runs = next(p, from, 5);
    return `${describe(p)}.\n\nNext runs:\n${runs.length ? runs.map(show).join("\n") : "none in the next 8 years (check the day and month)"}`;
  },
  examples: [
    {
      name: "weekday office hours",
      input: "*/15 9-17 * * MON-FRI",
      opts: { from: "2026-12-12 08:00" },
      expect:
        "Every 15 minutes, from 09:00 to 17:59, on Monday to Friday.\n\nNext runs:\nMon 14 Dec 2026, 09:00\nMon 14 Dec 2026, 09:15\nMon 14 Dec 2026, 09:30\nMon 14 Dec 2026, 09:45\nMon 14 Dec 2026, 10:00",
    },
    {
      name: "edge: day of month OR weekday",
      input: "30 6 1,15 * 5",
      opts: { from: "2026-12-12 08:00" },
      expect: (s) =>
        s.startsWith("At 06:30, on days 1 and 15 of the month or on Friday.") &&
        s.includes("Tue 15 Dec 2026, 06:30\nFri 18 Dec 2026, 06:30"),
    },
    {
      name: "edge: macro",
      input: "@weekly",
      opts: { from: "2026-12-12 08:00" },
      expect: (s) => s.startsWith("At 00:00, on Sunday.") && s.includes("Sun 13 Dec 2026, 00:00"),
    },
    { name: "invalid: minute 60", input: "60 * * * *", error: "minute" },
  ],
};
export default def;
