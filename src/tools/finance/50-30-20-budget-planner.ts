import { fmtMoney } from "../../core/format";
import { calc, num, row } from "../_lib/calc";

type Opt = { income: number; needs: number; wants: number; split: string };

const SPLITS: Record<string, [number, number, number]> = {
  "50-30-20": [50, 30, 20],
  "60-20-20": [60, 20, 20],
  "70-20-10": [70, 20, 10],
  "40-30-30": [40, 30, 30],
};

// Needs / wants / savings as shares of take-home pay (Elizabeth Warren's 50/30/20 rule, with common variants).
// Cross-checks: 50,000 → 25,000 / 15,000 / 10,000; spending 30,000 on needs is 10,000 over and leaves 5,000 to save
// if wants stay at 15,000.
const def = calc<Opt>({
  id: "50-30-20-budget-planner",
  name: "50/30/20 Budget Planner",
  category: "Finance",
  keywords: [
    "50 30 20 rule",
    "budget rule",
    "needs wants savings",
    "budget split",
    "salary budget",
    "monthly budget plan",
  ],
  about:
    "Split your monthly take-home pay into needs, wants and savings by the 50/30/20 rule or a variant, and see how your actual spending compares.",
  options: {
    defaults: { income: 50000, needs: 0, wants: 0, split: "50-30-20" },
    fields: [
      { key: "income", label: "Take-home pay a month", type: "number", min: 0, step: 1000 },
      {
        key: "split",
        label: "Rule",
        type: "segmented",
        choices: Object.keys(SPLITS).map((k) => [k, k.replace(/-/g, "/")] as [string, string]),
      },
      { key: "needs", label: "You spend on needs (rent, bills, food)", type: "number", min: 0, step: 500 },
      { key: "wants", label: "You spend on wants (eating out, fun)", type: "number", min: 0, step: 500 },
    ],
  },
  async run(_, o) {
    const inc = num(o.income, "Take-home pay", 0.01, 1e12);
    const [pn, pw, ps] = Object.hasOwn(SPLITS, o.split) ? SPLITS[o.split]! : SPLITS["50-30-20"]!;
    const needs = num(o.needs ?? 0, "Needs", 0, 1e12);
    const wants = num(o.wants ?? 0, "Wants", 0, 1e12);
    const [bn, bw, bs] = [(inc * pn) / 100, (inc * pw) / 100, (inc * ps) / 100];
    const rows: [string, string][] = [
      [`Needs (${pn}%)`, fmtMoney(bn)],
      [`Wants (${pw}%)`, fmtMoney(bw)],
      [`Savings and debt (${ps}%)`, fmtMoney(bs)],
    ];
    const diff = (spent: number, budget: number) =>
      spent > budget ? `${fmtMoney(spent - budget)} over` : `${fmtMoney(budget - spent)} under`;
    if (needs || wants) {
      const left = inc - needs - wants;
      rows.push(
        ["Needs vs budget", diff(needs, bn)],
        ["Wants vs budget", diff(wants, bw)],
        ["Left to save", `${fmtMoney(left)} (${Math.round((left / inc) * 100)}%)`],
      );
    }
    return {
      primary: { label: "to save each month", value: fmtMoney(bs) },
      rows,
      note: "Needs are what you must pay; wants are what you could cut. Paying down debt beyond the minimum counts as saving.",
    };
  },
  examples: [
    {
      name: "50,000 a month",
      input: null,
      expect: (o) => o.primary.value === "10,000.00" && row(o, "Needs (50%)") === "25,000.00",
    },
    {
      name: "actual spending over on needs",
      input: null,
      opts: { needs: 30000, wants: 15000 },
      expect: (o) => row(o, "Needs vs budget") === "5,000.00 over" && row(o, "Left to save") === "5,000.00 (10%)",
    },
    {
      name: "edge: the 70/20/10 variant",
      input: null,
      opts: { split: "70-20-10" },
      expect: (o) => o.primary.value === "5,000.00",
    },
    { name: "invalid: no income", input: null, opts: { income: 0 }, error: "Take-home pay" },
  ],
});
export default def;
