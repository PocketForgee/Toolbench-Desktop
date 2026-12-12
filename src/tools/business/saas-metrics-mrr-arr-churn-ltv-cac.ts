import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { start: number; added: number; lost: number; arpa: number; margin: number; sm: number; expansion: number };

// MRR = customers at month end × ARPA (+ expansion); ARR = 12 × MRR; logo churn = lost ÷ customers at start;
// LTV = ARPA × gross margin ÷ churn; CAC = sales and marketing ÷ new customers; payback = CAC ÷ (ARPA × margin).
// Cross-checks: 1,000 + 120 − 30 at 50 → MRR 54,500, ARR 654,000, churn 3.00%, LTV 1,333.33, CAC 250, 5.3 : 1,
// payback 6.3 months.
const def = calc<Opt>({
  id: "saas-metrics-mrr-arr-churn-ltv-cac",
  name: "SaaS Metrics (MRR/ARR/Churn/LTV/CAC)",
  category: "Business",
  keywords: ["saas metrics", "mrr arr", "churn rate", "ltv cac ratio", "cac payback", "customer lifetime value"],
  about:
    "A month of subscription numbers in, the standard SaaS metrics out: MRR, ARR, churn, customer lifetime value, CAC, LTV:CAC and payback.",
  options: {
    defaults: { start: 1000, added: 120, lost: 30, arpa: 50, margin: 80, sm: 30000, expansion: 0 },
    fields: [
      { key: "start", label: "Customers at the start of the month", type: "number", min: 1, max: 1e9, step: 1 },
      { key: "added", label: "New customers", type: "number", min: 0, max: 1e9, step: 1 },
      { key: "lost", label: "Customers who cancelled", type: "number", min: 0, max: 1e9, step: 1 },
      { key: "arpa", label: "Average revenue per customer a month", type: "number", min: 0, max: 1e9 },
      { key: "expansion", label: "Upgrades less downgrades (MRR)", type: "number", min: -1e12, max: 1e12 },
      { key: "margin", label: "Gross margin", type: "number", min: 1, max: 100, unit: "%" },
      { key: "sm", label: "Sales and marketing spend this month", type: "number", min: 0, max: 1e12 },
    ],
  },
  async run(_, o) {
    const start = num(o.start, "Customers", 1, 1e9);
    const lost = num(o.lost, "Cancelled", 0, 1e9);
    if (lost > start) throw new ToolError("More customers cancelled than you started with.");
    const added = num(o.added, "New customers", 0, 1e9);
    const arpa = num(o.arpa, "ARPA", 0, 1e9);
    const gm = num(o.margin, "Margin", 1, 100) / 100;
    const mrr = (start + added - lost) * arpa + num(o.expansion, "Expansion", -1e12, 1e12);
    const churn = lost / start;
    const ltv = churn > 0 ? (arpa * gm) / churn : null;
    const sm = num(o.sm, "Sales and marketing", 0, 1e12);
    const cac = added > 0 ? sm / added : null;
    return {
      primary: { label: "MRR", value: money(mrr) },
      rows: [
        ["ARR", money(mrr * 12)],
        ["Customers at month end", (start + added - lost).toLocaleString("en-US")],
        ["Logo churn a month", `${(churn * 100).toFixed(2)}%`],
        ["Customer lifetime", churn > 0 ? `${(1 / churn).toFixed(1)} months` : "no churn this month"],
        ["LTV", ltv === null ? "—" : money(ltv)],
        ["CAC", cac === null ? "—" : money(cac)],
        ["LTV : CAC", ltv !== null && cac ? `${(ltv / cac).toFixed(1)} : 1` : "—"],
        ["CAC payback", cac !== null && arpa > 0 ? `${(cac / (arpa * gm)).toFixed(1)} months` : "—"],
      ],
      note: "A common target is LTV : CAC of 3 : 1 or better and payback within 12 months.",
    };
  },
  examples: [
    {
      name: "1,000 customers, +120 −30",
      input: null,
      expect: (o) =>
        o.primary.value === "54,500.00" && row(o, "ARR") === "654,000.00" && row(o, "Logo churn a month") === "3.00%",
    },
    {
      name: "LTV, CAC and payback",
      input: null,
      expect: (o) =>
        row(o, "LTV") === "1,333.33" &&
        row(o, "CAC") === "250.00" &&
        row(o, "LTV : CAC") === "5.3 : 1" &&
        row(o, "CAC payback") === "6.3 months",
    },
    {
      name: "edge: no churn",
      input: null,
      opts: { lost: 0 },
      expect: (o) => row(o, "LTV") === "—" && row(o, "Customer lifetime") === "no churn this month",
    },
    { name: "invalid: more lost than had", input: null, opts: { lost: 2000 }, error: "cancelled" },
  ],
});
export default def;
