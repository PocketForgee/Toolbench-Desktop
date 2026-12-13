import { ToolError, type ToolDef } from "../../core/types";
import type { PdfDoc } from "../../core/pdfdoc";
import { safeName } from "../_lib/docpdf";

type Opt = { subjects: string; days: string; slots: string; title: string };

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Maths, 5" lines: a subject and its sessions a week. */
export function subjects(text: string) {
  const out: { name: string; n: number }[] = [];
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(.+?)[,:\s]\s*(\d+)$/.exec(l);
    if (!m) throw new ToolError(`“${l.slice(0, 40)}”: write a subject and its sessions a week, like Maths, 5.`);
    const n = +m[2]!;
    if (n < 1 || n > 50) throw new ToolError(`${m[1]!.trim()}: sessions a week must be 1 to 50.`);
    out.push({ name: m[1]!.trim().slice(0, 40), n });
  }
  if (!out.length) throw new ToolError("Add subjects, one per line, like Maths, 5.");
  if (out.length > 30) throw new ToolError("Up to 30 subjects.");
  return out;
}

/** Fills slots so each subject gets its sessions, spread over the week and never twice on one day if avoidable. */
export function plan(subs: { name: string; n: number }[], days: number, slots: number) {
  const total = subs.reduce((s, x) => s + x.n, 0);
  if (total > days * slots)
    throw new ToolError(
      `That's ${total} sessions but only ${days * slots} slots a week. Add days or slots, or cut sessions.`,
    );
  const left = subs.map((s) => s.n);
  const grid: string[][] = Array.from({ length: days }, () => Array<string>(slots).fill(""));
  // Slot by slot across the days, so sessions spread over the week and free slots fall late in the day.
  for (let s = 0; s < slots; s++)
    for (let d = 0; d < days; d++) {
      const today = new Set(grid[d]!);
      let best = -1;
      for (let i = 0; i < subs.length; i++) {
        if (!left[i]) continue;
        const fresh = !today.has(subs[i]!.name);
        const b = best < 0 ? null : !today.has(subs[best]!.name);
        if (best < 0 || (fresh && !b) || (fresh === b && left[i]! > left[best]!)) best = i;
      }
      if (best < 0) continue;
      grid[d]![s] = subs[best]!.name;
      left[best]!--;
    }
  return grid;
}

function build(o: Opt) {
  const subs = subjects(String(o.subjects ?? ""));
  const days = String(o.days ?? "")
    .split(/[\s,]+/)
    .map((d) => DAY_NAMES.find((n) => n.toLowerCase() === d.slice(0, 3).toLowerCase()))
    .filter((d, i, a): d is string => !!d && a.indexOf(d) === i);
  if (!days.length) throw new ToolError("Add study days, like Mon Tue Wed Thu Fri.");
  const slots = String(o.slots ?? "")
    .split("\n")
    .map((s) => s.trim().slice(0, 30))
    .filter(Boolean);
  if (!slots.length) throw new ToolError("Add time slots, one per line, like 16:00-17:00.");
  if (slots.length > 16) throw new ToolError("Up to 16 slots a day.");
  return { days, slots, grid: plan(subs, days.length, slots.length), subs };
}

const def: ToolDef<null, string, Opt> = {
  id: "study-timetable-maker",
  name: "Study Timetable Maker",
  category: "Student",
  template: "generator",
  keywords: ["study timetable", "study planner", "exam timetable", "weekly study schedule", "revision timetable"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Give your subjects and how many sessions each needs a week, your study days and time slots, and get a weekly timetable that spreads every subject across the week, avoiding the same subject twice in a day. Save it as a landscape A4 PDF to pin up.",
  options: {
    defaults: {
      subjects: "Maths, 5\nPhysics, 4\nChemistry, 4\nEnglish, 2\nBiology, 3",
      days: "Mon Tue Wed Thu Fri Sat",
      slots: "16:30-17:30\n17:45-18:45\n19:30-20:30",
      title: "Class 11 study plan",
    },
    fields: [
      { key: "subjects", label: "Subjects and sessions a week (Maths, 5)", type: "text", multiline: true },
      { key: "days", label: "Study days", type: "text" },
      { key: "slots", label: "Time slots, one per line", type: "text", multiline: true },
      { key: "title", label: "Title", type: "text" },
    ],
  },
  async run(_, o) {
    const { days, slots, grid, subs } = build(o);
    const w = Math.max(5, ...slots.map((s) => s.length));
    const cw = Math.max(4, ...grid.flat().map((s) => s.length));
    const row = (a: string, cells: string[]) => [a.padEnd(w), ...cells.map((c) => c.padEnd(cw))].join(" | ").trimEnd();
    const lines = [
      row("Time", days),
      [w, ...days.map(() => cw)].map((n) => "-".repeat(n)).join("-|-"),
      ...slots.map((s, i) =>
        row(
          s,
          grid.map((d) => d[i] || "—"),
        ),
      ),
    ];
    const counts = subs.map((s) => `${s.name}: ${s.n}`).join(" · ");
    const free = grid.flat().filter((c) => !c).length;
    return [String(o.title ?? "").trim(), ...lines, "", `${counts}${free ? ` · ${free} free slots` : ""}`]
      .filter((l, i) => i || l)
      .join("\n");
  },
  pdf: (_, o): PdfDoc[] => {
    const { days, slots, grid } = build(o);
    const title = String(o.title ?? "").trim() || "Study timetable";
    return [
      {
        name: safeName(title),
        page: "a4",
        landscape: true,
        marginMm: 14,
        title,
        blocks: [
          { type: "text", text: title, size: 20, bold: true, gap: 10 },
          {
            type: "table",
            cols: [{ w: 1.2 }, ...days.map(() => ({ w: 1, align: "center" as const }))],
            head: ["Time", ...days],
            rows: slots.map((s, i) => [s, ...grid.map((d) => d[i] || "—")]),
            size: 12,
            fill: "#e8eef6",
            lines: "#cfcad6",
          },
        ],
      },
    ];
  },
  examples: [
    {
      name: "five subjects",
      input: null,
      expect: (r) =>
        r.startsWith("Class 11 study plan") &&
        r.includes("Mon") &&
        (r.match(/Maths/g) ?? []).length === 6 &&
        !r.includes("free slots"),
    },
    {
      name: "edge: exactly full",
      input: null,
      opts: { subjects: "A, 2\nB, 2", days: "Mon Tue", slots: "9-10\n10-11" },
      expect: (r) => !r.includes("free") && !r.includes("—"),
    },
    { name: "invalid: too many sessions", input: null, opts: { subjects: "Maths, 40" }, error: "only 18 slots" },
  ],
};
export default def;
