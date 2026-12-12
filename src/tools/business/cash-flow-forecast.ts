import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";
import { monthIndex, monthName } from "../_lib/month";

type Opt = {
  opening: number;
  inflow: number;
  outflow: number;
  inGrowth: number;
  outGrowth: number;
  months: number;
  oneOff: string;
  start: string;
};

/** "3, -50000" lines: month number, amount (negative = money out). */
function parseOneOffs(text: string, months: number) {
  const map = new Map<number, number>();
  for (const raw of String(text ?? "").split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(\d+)\s*[,:]\s*(-|−)?\s*([\d.]+)(?:\s*[,:]\s*.*)?$/.exec(l.replace(/(\d),(?=\d{3}\b)/g, "$1"));
    if (!m || +m[1]! < 1 || +m[1]! > months)
      throw new ToolError(`One-offs: write "month, amount" with a month from 1 to ${months} ("${l.slice(0, 30)}").`);
    map.set(+m[1]!, (map.get(+m[1]!) ?? 0) + (m[2] ? -1 : 1) * +m[3]!);
  }
  return map;
}

// Each month: closing = opening + inflow − outflow + one-offs; inflow and outflow grow by their monthly rates.
// Cross-checks: 100,000 opening, 80,000 in (+5%), 90,000 out (+2%), −50,000 in month 3 → lowest 23,686.89 in month
// 5, 116,282.05 after 12 months.
const def = calc<Opt>({
  id: "cash-flow-forecast",
  name: "Cash Flow Forecast",
  category: "Business",
  keywords: [
    "cash flow forecast",
    "cash projection",
    "monthly cash flow",
    "closing balance",
    "cash planning",
    "13 week cash flow",
  ],
  about:
    "A month-by-month cash forecast from your opening balance, regular money in and out with growth, and one-off payments: the lowest point and when you would go negative.",
  options: {
    defaults: {
      opening: 100000,
      inflow: 80000,
      outflow: 90000,
      inGrowth: 5,
      outGrowth: 2,
      months: 12,
      oneOff: "3, -50000, new equipment",
      start: "2027-01",
    },
    fields: [
      { key: "opening", label: "Opening balance", type: "number", min: -1e13, max: 1e13 },
      { key: "inflow", label: "Money in a month", type: "number", min: 0, max: 1e12 },
      {
        key: "inGrowth",
        label: "Growth of money in",
        type: "number",
        min: -50,
        max: 100,
        step: 0.1,
        unit: "% a month",
      },
      { key: "outflow", label: "Money out a month", type: "number", min: 0, max: 1e12 },
      {
        key: "outGrowth",
        label: "Growth of money out",
        type: "number",
        min: -50,
        max: 100,
        step: 0.1,
        unit: "% a month",
      },
      { key: "months", label: "Months", type: "number", min: 1, max: 60, step: 1 },
      { key: "oneOff", label: "One-offs: month, amount, note", type: "text", multiline: true },
      { key: "start", label: "First month", type: "text", placeholder: "2027-01" },
    ],
  },
  async run(_, o) {
    const n = num(o.months, "Months", 1, 60);
    const start = monthIndex(o.start, "First month");
    const extra = parseOneOffs(o.oneOff, n);
    let bal = num(o.opening, "Opening balance", -1e13, 1e13);
    const gi = 1 + num(o.inGrowth, "Growth in", -50, 100) / 100;
    const go = 1 + num(o.outGrowth, "Growth out", -50, 100) / 100;
    const inflow = num(o.inflow, "Money in", 0, 1e12);
    const outflow = num(o.outflow, "Money out", 0, 1e12);
    let low = { v: Infinity, m: 0 };
    let firstNeg = 0;
    const rows: string[][] = [];
    for (let m = 1; m <= n; m++) {
      const i = inflow * gi ** (m - 1);
      const x = outflow * go ** (m - 1);
      const e = extra.get(m) ?? 0;
      const open = bal;
      bal = open + i - x + e;
      if (bal < low.v) low = { v: bal, m };
      if (bal < 0 && !firstNeg) firstNeg = m;
      rows.push([monthName(start + m - 1), money(open), money(i), money(x), e ? money(e) : "", money(bal)]);
    }
    return {
      primary: { label: `balance after ${n} months`, value: money(bal) },
      rows: [
        ["Lowest balance", `${money(low.v)} in ${monthName(start + low.m - 1)}`],
        ["Goes negative", firstNeg ? monthName(start + firstNeg - 1) : "never in this period"],
      ],
      table: { caption: "By month", head: ["Month", "Opening", "In", "Out", "One-off", "Closing"], rows },
    };
  },
  examples: [
    {
      name: "12 months with a one-off",
      input: null,
      expect: (o) => o.primary.value === "116,282.05" && row(o, "Lowest balance") === "23,686.89 in May 2027",
    },
    { name: "never negative", input: null, expect: (o) => row(o, "Goes negative") === "never in this period" },
    {
      name: "edge: goes negative",
      input: null,
      opts: { inGrowth: 0, outGrowth: 0, oneOff: "" },
      expect: (o) => row(o, "Goes negative") === "Nov 2027",
    },
    {
      name: "invalid: one-off outside the period",
      input: null,
      opts: { oneOff: "20, 100" },
      error: "month from 1 to 12",
    },
  ],
});
export default def;
