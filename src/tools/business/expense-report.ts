import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { d, sum } from "../_lib/fin";
import { CUR_FIELD, cur, docSvg, fmt, parseRows } from "../_lib/doc";
import type { Dec } from "../_lib/money";

type Opt = {
  company: string;
  name: string;
  dept: string;
  period: string;
  purpose: string;
  lines: string;
  advance: number;
  cur: string;
};

// Total = sum of the lines; by category; due to the employee = total − advance (negative: to return). Check: 3,450 +
// 1,200 + 860 + 4,800 = 10,310; travel 4,650; with a 5,000 advance → 5,310 due.
const def: ToolDef<null, string, Opt> = {
  id: "expense-report",
  name: "Expense Report",
  category: "Business",
  template: "generator",
  image: { name: "expense-report", scale: 2 },
  keywords: [
    "expense report",
    "expense claim",
    "reimbursement form",
    "travel expenses",
    "expense sheet",
    "petty cash claim",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "An expense claim from your receipts (date, category, description, amount): totals by category, less any advance, with lines for signatures.",
  options: {
    defaults: {
      company: "Acme Tools Pvt Ltd",
      name: "Asha Rao",
      dept: "Sales",
      period: "1–7 Dec 2026",
      purpose: "Client visits, Mumbai",
      lines:
        "02 Dec, Travel, Flight Pune–Mumbai, 3450\n02 Dec, Travel, Taxi to client, 1200\n03 Dec, Meals, Client lunch, 860\n03 Dec, Lodging, Hotel 2 nights, 4800",
      advance: 5000,
      cur: "₹",
    },
    fields: [
      { key: "company", label: "Company", type: "text" },
      { key: "name", label: "Employee", type: "text" },
      { key: "dept", label: "Department", type: "text" },
      { key: "period", label: "Period", type: "text" },
      { key: "purpose", label: "Purpose", type: "text" },
      { key: "lines", label: "Expenses: date, category, description, amount", type: "text", multiline: true },
      { key: "advance", label: "Advance received", type: "number", min: 0, max: 1e12 },
      CUR_FIELD,
    ],
  },
  async run(_, o) {
    const rows = parseRows(o.lines, "Expenses", 1, "date, category, description, amount", 50).map((r) => {
      if (r.text.length < 2)
        throw new ToolError(
          `Expenses: write each line as date, category, description, amount ("${r.text.join(", ")}").`,
        );
      if (r.n[0]! < 0) throw new ToolError("Amounts can't be negative.");
      return { date: r.text[0]!, cat: r.text[1]!, desc: r.text.slice(2).join(", "), v: d(r.n[0]!) };
    });
    if (!rows.length) throw new ToolError("Add at least one expense.");
    const c = cur(o.cur);
    const m = fmt(c);
    const total = sum(rows.map((r) => r.v));
    const byCat = new Map<string, Dec>();
    for (const r of rows) byCat.set(r.cat, (byCat.get(r.cat) ?? d(0)).plus(r.v));
    const adv = d(num(o.advance, "Advance", 0, 1e12));
    const due = total.minus(adv);
    return docSvg({
      title: "Expense report",
      sub: [`Period: ${o.period}`, `Purpose: ${o.purpose}`],
      from: [String(o.company ?? "")],
      blocks: [
        {
          label: "Employee",
          lines: [String(o.name ?? ""), ...(String(o.dept ?? "").trim() ? [`Department: ${o.dept}`] : [])],
        },
      ],
      head: ["Date", "Category", "Description", "Amount"],
      widths: [0.14, 0.18, 0.48, 0.2],
      right: [false, false, false, true],
      rows: rows.map((r) => [r.date, r.cat, r.desc, m(r.v)]),
      totals: [
        ...[...byCat].map(([k, v]) => [k, m(v)] as [string, string]),
        ["Total expenses", m(total)],
        ...(adv.gt(0) ? [["Less advance", `−${m(adv)}`] as [string, string]] : []),
        [due.gte(0) ? "Due to employee" : "To return to company", m(due.abs())],
      ],
      notes: ["Receipts attached for every line."],
      signature: ["Employee signature and date", "Approved by"],
    });
  },
  examples: [
    {
      name: "4 expenses less 5,000 advance",
      input: null,
      expect: (s) =>
        s.includes("₹10,310.00") && s.includes("₹4,650.00") && s.includes("Due to employee") && s.includes("₹5,310.00"),
    },
    {
      name: "advance bigger than spend",
      input: null,
      opts: { advance: 12000 },
      expect: (s) => s.includes("To return to company") && s.includes("₹1,690.00"),
    },
    {
      name: "edge: no description",
      input: null,
      opts: { lines: "04 Dec, Parking, 150", advance: 0 },
      expect: (s) => s.includes("Parking") && s.includes("₹150.00") && !s.includes("Less advance"),
    },
    {
      name: "invalid: missing category",
      input: null,
      opts: { lines: "150" },
      error: "date, category, description, amount",
    },
  ],
};
export default def;
