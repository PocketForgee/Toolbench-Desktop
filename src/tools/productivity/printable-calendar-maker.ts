import { ToolError } from "../../core/types";
import { colorOf, str, type Design, type El } from "../_lib/design";
import { monthIndex } from "../_lib/month";
import { makerTool } from "../_lib/maker";

type Opt = { start: string; months: string; week: string; title: string; events: string; color: string; size: string };

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SIZES: Record<string, [number, number]> = { a4: [297, 210], letter: [279.4, 215.9] };

/** "2027-01-26 Republic Day" lines by date; a bad line names itself. */
export function events(text: string) {
  const out = new Map<string, string[]>();
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(\d{4})-(\d{2})-(\d{2})\s+(.+)$/.exec(l);
    const d = m && new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
    if (!m || !d || d.getUTCDate() !== +m[3]! || d.getUTCMonth() !== +m[2]! - 1)
      throw new ToolError(`“${l.slice(0, 40)}”: write events as YYYY-MM-DD and the name.`);
    const k = `${m[1]}-${m[2]}-${m[3]}`;
    out.set(k, [...(out.get(k) ?? []), m[4]!.slice(0, 60)]);
  }
  return out;
}

/** Weeks of a month as rows of day numbers (0 for days outside it). */
export function weeks(year: number, month: number, monday: boolean) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const lead = monday ? (first + 6) % 7 : first;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [...Array<number>(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  return Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
}

function month(i: number, o: Opt, ev: Map<string, string[]>): Design {
  const [W, H] = Object.hasOwn(SIZES, String(o.size)) ? SIZES[String(o.size)]! : SIZES.a4!;
  const c = colorOf(o.color, "#2b4c7e");
  const [year, mo] = [Math.floor(i / 12), i % 12];
  const monday = o.week === "mon";
  const names = monday ? [...DAYS.slice(1), DAYS[0]!] : DAYS;
  const m = 12;
  const els: El[] = [
    { t: "text", x: m, y: 9, w: 150, text: `${MONTHS[mo]} ${year}`, size: 26, bold: true, color: c, max: 1 },
    {
      t: "text",
      x: W - m - 120,
      y: 13,
      w: 120,
      text: str(o.title, 80),
      size: 11,
      color: "#5d5869",
      align: "right",
      max: 1,
    },
  ];
  const rows = weeks(year, mo, monday);
  const top = 30;
  const cw = (W - 2 * m) / 7;
  const ch = (H - top - 7 - m) / rows.length;
  names.forEach((d, k) =>
    els.push({
      t: "text",
      x: m + k * cw,
      y: top,
      w: cw,
      text: d,
      size: 9,
      bold: true,
      color: (monday ? k >= 5 : k === 0 || k === 6) ? c : "#5d5869",
      align: "center",
    }),
  );
  rows.forEach((wk, r) =>
    wk.forEach((day, k) => {
      const x = m + k * cw;
      const y = top + 7 + r * ch;
      const weekend = monday ? k >= 5 : k === 0 || k === 6;
      els.push({
        t: "rect",
        x,
        y,
        w: cw,
        h: ch,
        fill: day ? (weekend ? "#f6f3f9" : "#ffffff") : "#fbfafc",
        stroke: "#cfcad6",
        sw: 0.5,
      });
      if (!day) return;
      els.push({
        t: "text",
        x: x + 2,
        y: y + 1.5,
        w: cw - 4,
        text: String(day),
        size: 11,
        bold: true,
        color: weekend ? c : "#2b2838",
      });
      const key = `${year}-${String(mo + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const list = ev.get(key);
      if (list)
        els.push({
          t: "text",
          x: x + 2,
          y: y + 7,
          w: cw - 4,
          text: list.join("\n"),
          size: 6.5,
          color: c,
          max: Math.max(1, Math.floor((ch - 8) / 3.1)),
        });
    }),
  );
  return { w: W, h: H, bg: "#ffffff", els };
}

export function calendar(o: Opt): Design[] {
  const start = monthIndex(o.start, "Start month");
  const count = Math.max(1, Math.min(12, Math.round(Number(o.months)) || 1));
  const ev = events(str(o.events, 20000));
  return Array.from({ length: count }, (_, k) => month(start + k, o, ev));
}

export default makerTool<Opt>({
  id: "printable-calendar-maker",
  name: "Printable Calendar Maker",
  category: "Productivity",
  keywords: [
    "printable calendar",
    "monthly calendar",
    "wall calendar",
    "calendar pdf",
    "year planner",
    "calendar template",
  ],
  about:
    "Make a printable monthly calendar for 1 to 12 months on landscape A4 or Letter, with weeks starting Monday or Sunday, weekends shaded, and your own events and holidays written in their days. One page per month in the PDF.",
  options: {
    defaults: {
      start: "2027-01",
      months: "1",
      week: "mon",
      title: "Family calendar",
      events:
        "2027-01-01 New Year's Day\n2027-01-14 Makar Sankranti\n2027-01-26 Republic Day\n2027-01-09 Asha's birthday",
      color: "#2b4c7e",
      size: "a4",
    },
    fields: [
      { key: "start", label: "First month (YYYY-MM)", type: "text" },
      {
        key: "months",
        label: "Months",
        type: "segmented",
        choices: [
          ["1", "1"],
          ["3", "3"],
          ["6", "6"],
          ["12", "12"],
        ],
      },
      {
        key: "week",
        label: "Weeks start on",
        type: "segmented",
        choices: [
          ["mon", "Monday"],
          ["sun", "Sunday"],
        ],
      },
      { key: "title", label: "Title", type: "text" },
      { key: "events", label: "Events, one per line: YYYY-MM-DD name", type: "text", multiline: true },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "size",
        label: "Paper",
        type: "segmented",
        choices: [
          ["a4", "A4"],
          ["letter", "Letter"],
        ],
      },
    ],
  },
  designs: calendar,
  file: (o) => `Calendar ${str(o.start, 7)}`,
  scale: 2,
  examples: [
    {
      name: "January 2027",
      input: null,
      expect: (s) => s.includes("January 2027") && s.includes("Republic Day") && s.includes(">31<"),
    },
    {
      name: "edge: three months from Sunday",
      input: null,
      opts: { months: "3", week: "sun", events: "" },
      expect: (s) => s.includes("March 2027"),
    },
    { name: "invalid: bad event date", input: null, opts: { events: "2027-02-30 Nope" }, error: "YYYY-MM-DD" },
  ],
});
