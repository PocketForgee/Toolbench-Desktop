import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { people: string; shifts: string; days: number; per: number; startDay: string; restAfterLast: boolean };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const list = (s: string, what: string, max: number) => {
  const out = String(s ?? "")
    .split(/\n|,/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (new Set(out.map((x) => x.toLowerCase())).size !== out.length) throw new ToolError(`${what}: each name once.`);
  if (out.length > max) throw new ToolError(`${what}: up to ${max}.`);
  return out;
};

/** Fill each day's shifts with whoever has worked least (then longest ago), never twice a day. */
export function schedule(people: string[], shifts: string[], days: number, per: number, rest: boolean) {
  const count = new Map(people.map((p) => [p, 0]));
  const last = new Map(people.map((p) => [p, -1]));
  const grid: string[][][] = [];
  let lastShiftCrew: string[] = [];
  for (let d = 0; d < days; d++) {
    const today = new Set<string>();
    const dayRow: string[][] = [];
    for (let s = 0; s < shifts.length; s++) {
      const blocked = new Set([...today, ...(rest && s === 0 ? lastShiftCrew : [])]);
      const pick = people
        .filter((p) => !blocked.has(p))
        .sort(
          (a, b) =>
            count.get(a)! - count.get(b)! || last.get(a)! - last.get(b)! || people.indexOf(a) - people.indexOf(b),
        )
        .slice(0, per);
      if (pick.length < per)
        throw new ToolError(
          `Not enough people: day ${d + 1} needs ${shifts.length * per}${rest ? " plus rest after the last shift" : ""}.`,
        );
      for (const p of pick) {
        today.add(p);
        count.set(p, count.get(p)! + 1);
        last.set(p, d * shifts.length + s);
      }
      dayRow.push(pick);
      if (s === shifts.length - 1) lastShiftCrew = pick;
    }
    grid.push(dayRow);
  }
  return { grid, count };
}

// Greedy fair rota: each slot takes the people with the fewest shifts so far, then the ones who worked longest ago;
// nobody works two shifts on one day, and optionally nobody goes from the last shift straight into the first. Check:
// 4 people, 3 shifts, 7 days → 21 shifts split 6, 5, 5, 5.
const def = calc<Opt>({
  id: "shift-scheduler",
  name: "Shift Scheduler",
  category: "Business",
  keywords: ["shift scheduler", "rota maker", "roster generator", "staff schedule", "duty roster", "shift planner"],
  about:
    "A fair weekly rota from your staff and shifts: everyone gets about the same number, no one works twice a day, with rest after a night shift if you like. Copy it as CSV.",
  options: {
    defaults: {
      people: "Asha\nBen\nChen\nDiya",
      shifts: "Morning\nEvening\nNight",
      days: 7,
      per: 1,
      startDay: "Mon",
      restAfterLast: false,
    },
    fields: [
      { key: "people", label: "People, one a line", type: "text", multiline: true },
      { key: "shifts", label: "Shifts in a day, in order", type: "text", multiline: true },
      { key: "days", label: "Days", type: "number", min: 1, max: 62, step: 1 },
      { key: "per", label: "People per shift", type: "number", min: 1, max: 50, step: 1 },
      { key: "startDay", label: "Starts on", type: "select", choices: DAYS.map((d) => [d, d]) },
      { key: "restAfterLast", label: "No first shift straight after the last one", type: "toggle" },
    ],
  },
  async run(_, o) {
    const people = list(o.people, "People", 200);
    const shifts = list(o.shifts, "Shifts", 12);
    if (!people.length || !shifts.length) throw new ToolError("Add people and shifts.");
    const days = num(o.days, "Days", 1, 62);
    const { grid, count } = schedule(
      people,
      shifts,
      days,
      num(o.per, "People per shift", 1, 50),
      o.restAfterLast === true,
    );
    const first = Math.max(0, DAYS.indexOf(o.startDay));
    const counts = [...count.values()];
    return {
      primary: {
        label: "shifts each",
        value:
          Math.min(...counts) === Math.max(...counts)
            ? String(counts[0])
            : `${Math.min(...counts)}–${Math.max(...counts)}`,
      },
      rows: people.map((p) => [p, `${count.get(p)} shifts`] as [string, string]),
      table: {
        caption: "Rota",
        head: ["Day", ...shifts],
        rows: grid.map((r, i) => [`${DAYS[(first + i) % 7]} ${i + 1}`, ...r.map((c) => c.join(", "))]),
      },
    };
  },
  examples: [
    {
      name: "4 people, 3 shifts, a week",
      input: null,
      expect: (o) =>
        o.primary.value === "5–6" &&
        row(o, "Asha") === "6 shifts" &&
        o.table!.rows[0]!.join() === "Mon 1,Asha,Ben,Chen",
    },
    {
      name: "nobody twice a day",
      input: null,
      expect: (o) => o.table!.rows.every((r) => new Set(r.slice(1)).size === 3),
    },
    {
      name: "edge: rest after nights",
      input: null,
      opts: { restAfterLast: true },
      expect: (o) => o.table!.rows.slice(1).every((r, i) => r[1] !== o.table!.rows[i]![3]),
    },
    { name: "invalid: too few people", input: null, opts: { people: "Asha\nBen" }, error: "Not enough people" },
  ],
});
export default def;
