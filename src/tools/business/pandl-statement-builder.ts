import { ToolError } from "../../core/types";
import { num } from "../_lib/calc";
import { CUR_FIELD, cur, fmt, parseRows } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";

type Opt = {
  company: string;
  period: string;
  income: string;
  cogs: string;
  expenses: string;
  tax: number;
  cur: string;
};

const sum = (rows: { n: number[] }[]) => rows.reduce((a, r) => a.plus(d(r.n[0]!)), d(0));

// Check: revenue 1,200,000 + 30,000 = 1,230,000; COGS 450,000 → gross 780,000 (63.4%); expenses 360,000 →
// operating 420,000 (34.1%); tax 25% 105,000; net 315,000 (25.6%).
export default docTool<Opt>({
  id: "pandl-statement-builder",
  name: "P&L Statement Builder",
  keywords: ["profit and loss statement", "p&l", "income statement", "profit loss account", "net profit calculator"],
  about:
    "A profit and loss statement from your income, cost of goods and expenses: gross profit, operating profit, tax and net profit, each with its margin. Save it as a PDF or PNG.",
  options: {
    defaults: {
      company: "Acme Studio",
      period: "1 April 2025 to 31 March 2026",
      income: "Design fees, 1200000\nInterest, 30000",
      cogs: "Freelancers, 450000",
      expenses: "Rent, 240000\nSoftware, 60000\nTravel, 60000",
      tax: 25,
      cur: "₹",
    },
    fields: [
      { key: "company", label: "Business name", type: "text" },
      { key: "period", label: "Period", type: "text" },
      { key: "income", label: "Income: name, amount", type: "text", multiline: true },
      { key: "cogs", label: "Cost of goods or direct costs: name, amount", type: "text", multiline: true },
      { key: "expenses", label: "Operating expenses: name, amount", type: "text", multiline: true },
      { key: "tax", label: "Income tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      CUR_FIELD,
    ],
  },
  file: (o) => `P&L ${o.company}`,
  spec(o) {
    const inc = parseRows(o.income, "Income", 1, "name, amount");
    const cogs = parseRows(o.cogs, "Direct costs", 1, "name, amount");
    const exp = parseRows(o.expenses, "Expenses", 1, "name, amount");
    if (!inc.length) throw new ToolError("Add at least one line of income.");
    if ([...inc, ...cogs, ...exp].some((r) => r.n[0]! < 0)) throw new ToolError("Write amounts as positive numbers.");
    const m = fmt(cur(o.cur));
    const rev = sum(inc);
    const gross = rev.minus(sum(cogs));
    const op = gross.minus(sum(exp));
    const tax = op.gt(0)
      ? op
          .mul(num(o.tax, "Income tax", 0, 100))
          .div(100)
          .toDecimalPlaces(2)
      : d(0);
    const net = op.minus(tax);
    const pct = (x: ReturnType<typeof d>) =>
      rev.isZero() ? "–" : `${x.div(rev).mul(100).toDecimalPlaces(1).toString()}%`;
    const line = (label: string, v: ReturnType<typeof d>, margin = "") => [label, margin, m(v)];
    const rows = [
      ...inc.map((r) => line(r.text.join(", "), d(r.n[0]!))),
      line("Total income", rev),
      ...cogs.map((r) => line(r.text.join(", "), d(r.n[0]!).neg())),
      line("Gross profit", gross, pct(gross)),
      ...exp.map((r) => line(r.text.join(", "), d(r.n[0]!).neg())),
      line("Operating profit", op, pct(op)),
    ];
    return {
      title: "Profit and loss",
      sub: [String(o.period ?? "")],
      from: [String(o.company ?? "").trim() || "Business"],
      blocks: [],
      head: ["", "Margin", "Amount"],
      widths: [0.6, 0.15, 0.25],
      right: [false, true, true],
      rows,
      totals: [
        ["Operating profit", m(op)],
        [`Income tax (${o.tax}%)`, `−${m(tax)}`],
        [`Net profit (${pct(net)})`, m(net)],
      ],
      notes: op.lt(0) ? ["A loss: no tax is worked out on it."] : [],
    };
  },
  examples: [
    {
      name: "the worked example",
      input: null,
      expect: (s) =>
        s.includes("₹1,230,000.00") &&
        s.includes("₹780,000.00") &&
        s.includes("63.4%") &&
        s.includes("₹315,000.00") &&
        s.includes("25.6%"),
    },
    {
      name: "a loss pays no tax",
      input: null,
      opts: { expenses: "Rent, 900000" },
      expect: (s) => s.includes("−₹120,000.00") && s.includes("A loss"),
    },
    { name: "edge: no direct costs", input: null, opts: { cogs: "" }, expect: (s) => s.includes("Gross profit") },
    { name: "invalid: no income", input: null, opts: { income: "" }, error: "income" },
  ],
});
