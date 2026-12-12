import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { d, sum } from "../_lib/fin";
import { amountWords, cut, CUR_FIELD, cur, docSvg, fmt, linesOf } from "../_lib/doc";
import type { Dec } from "../_lib/money";

type Opt = {
  from: string;
  to: string;
  no: string;
  date: string;
  rate: number;
  sheet: string;
  group: boolean;
  tax: number;
  cur: string;
  terms: string;
};

/** "2:30" or "2.5" or "150m" → hours. */
export function hoursOf(s: string): number | null {
  const t = s.trim();
  let m = /^(\d+):([0-5]\d)$/.exec(t);
  if (m) return +m[1]! + +m[2]! / 60;
  m = /^(\d+(?:\.\d+)?)\s*h?$/.exec(t);
  if (m) return +m[1]!;
  m = /^(\d+)\s*m(?:in)?$/.exec(t);
  return m ? +m[1]! / 60 : null;
}

// Hours from each line (decimal, h:mm or minutes) × hourly rate, optionally grouped by task. Check: 3 + 2:30 + 0:45 =
// 6.25 h × 40 = 250.00; grouped → Wireframes 5.5 h (220.00), Client call 0.75 h (30.00).
const def: ToolDef<null, string, Opt> = {
  id: "timesheet-to-invoice",
  name: "Timesheet to Invoice",
  category: "Business",
  template: "generator",
  image: { name: "timesheet-invoice", scale: 2 },
  keywords: [
    "timesheet to invoice",
    "hourly invoice",
    "billable hours",
    "freelance invoice",
    "time tracking invoice",
    "hours times rate",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Paste your time log (date, task, hours) and get an invoice: hours in decimals or h:mm, line by line or grouped by task, times your hourly rate, with tax.",
  options: {
    defaults: {
      from: "Asha Rao, Design\n7 Lake View, Bengaluru 560001",
      to: "Northwind Ltd\n221 King St, London",
      no: "INV-0042",
      date: "12 Dec 2026",
      rate: 40,
      sheet: "2026-12-01, Wireframes, 3\n2026-12-02, Wireframes, 2:30\n2026-12-03, Client call, 0:45",
      group: false,
      tax: 0,
      cur: "$",
      terms: "Payment due in 14 days.",
    },
    fields: [
      { key: "from", label: "From: name, then address", type: "text", multiline: true },
      { key: "to", label: "Bill to: name, then address", type: "text", multiline: true },
      { key: "no", label: "Invoice number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "rate", label: "Hourly rate", type: "number", min: 0, max: 1e7 },
      { key: "sheet", label: "Time log: date, task, hours (2.5 or 2:30)", type: "text", multiline: true },
      { key: "group", label: "One line per task", type: "toggle" },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      CUR_FIELD,
      { key: "terms", label: "Terms", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const log: { date: string; task: string; h: number }[] = [];
    for (const raw of String(o.sheet ?? "").split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const parts = l.split(l.includes("|") ? "|" : /,|\t/).map((p) => p.trim());
      const h = hoursOf(parts.at(-1) ?? "");
      if (parts.length < 2 || h === null || h > 24 * 31)
        throw new ToolError(`Time log: write each line as date, task, hours ("${cut(l, 30)}").`);
      log.push(
        parts.length >= 3
          ? { date: parts[0]!, task: parts.slice(1, -1).join(", "), h }
          : { date: "", task: parts[0]!, h },
      );
    }
    if (!log.length) throw new ToolError("Add at least one line of time.");
    if (log.length > 60) throw new ToolError("Up to 60 lines of time.");
    const rate = num(o.rate, "Rate", 0, 1e7);
    const c = cur(o.cur);
    const m = fmt(c);
    const hrs = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(2).replace(/0$/, ""));
    let rows: string[][];
    let amounts: Dec[];
    if (o.group === true) {
      const g = new Map<string, number>();
      for (const e of log) g.set(e.task, (g.get(e.task) ?? 0) + e.h);
      amounts = [...g.values()].map((h) => d(h).mul(rate).toDecimalPlaces(2));
      rows = [...g].map(([task, h], i) => [task, hrs(h), m(rate), m(amounts[i]!)]);
    } else {
      amounts = log.map((e) => d(e.h).mul(rate).toDecimalPlaces(2));
      rows = log.map((e, i) => [[e.date, e.task].filter(Boolean).join(" · "), hrs(e.h), m(rate), m(amounts[i]!)]);
    }
    const sub = sum(amounts);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const tax = sub.mul(taxPct).div(100).toDecimalPlaces(2);
    const total = sub.plus(tax);
    const allH = log.reduce((a, e) => a + e.h, 0);
    return docSvg({
      title: "Invoice",
      sub: [`No. ${o.no}`, `Date: ${o.date}`],
      from: linesOf(o.from),
      blocks: [{ label: "Bill to", lines: linesOf(o.to, 6) }],
      head: ["Work", "Hours", "Rate", "Amount"],
      widths: [0.52, 0.14, 0.16, 0.18],
      right: [false, true, true, true],
      rows,
      totals: [
        [`Total hours`, hrs(allH)],
        ["Subtotal", m(sub)],
        ...(taxPct ? [[`Tax (${taxPct}%)`, m(tax)] as [string, string]] : []),
        ["Amount due", m(total)],
      ],
      words: amountWords(total, c),
      notes: linesOf(o.terms, 4),
    });
  },
  examples: [
    {
      name: "6.25 hours at 40",
      input: null,
      expect: (s) => s.includes("$250.00") && s.includes("6.25") && s.includes("2026-12-02 · Wireframes"),
    },
    {
      name: "grouped by task",
      input: null,
      opts: { group: true },
      expect: (s) => s.includes("$220.00") && s.includes("5.5") && s.includes("$30.00"),
    },
    {
      name: "edge: minutes and tax",
      input: null,
      opts: { sheet: "Support, 90m", tax: 20 },
      expect: (s) => s.includes("$60.00") && s.includes("$12.00") && s.includes("$72.00"),
    },
    { name: "invalid: no hours", input: null, opts: { sheet: "2026-12-01, Design" }, error: "date, task, hours" },
  ],
};
export default def;
