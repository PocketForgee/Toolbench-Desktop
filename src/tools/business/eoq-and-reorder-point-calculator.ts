import { buy, calc, num, row } from "../_lib/calc";

type Opt = { demand: number; order: number; hold: number; lead: number; safety: number; days: number };

// EOQ (Harris–Wilson) = √(2 × annual demand × cost per order ÷ holding cost per unit per year). Reorder point =
// daily demand × lead time + safety stock. Cross-checks: 12,000 a year, 50 an order, 2 to hold → 774.6 → 775 units,
// 15.5 orders a year, yearly cost 1,549.19; 7-day lead, 100 safety → reorder at 331 (330.14 rounded up).
const def = calc<Opt>({
  id: "eoq-and-reorder-point-calculator",
  name: "EOQ & Reorder Point Calculator",
  category: "Business",
  keywords: [
    "eoq calculator",
    "economic order quantity",
    "reorder point",
    "safety stock",
    "inventory ordering",
    "stock replenishment",
  ],
  about:
    "The order size that keeps ordering plus holding costs lowest (EOQ), how often to order, and the stock level at which to reorder.",
  options: {
    defaults: { demand: 12000, order: 50, hold: 2, lead: 7, safety: 100, days: 365 },
    fields: [
      { key: "demand", label: "Units used a year", type: "number", min: 1, max: 1e12, step: 1 },
      { key: "order", label: "Cost per order", type: "number", min: 0.01, max: 1e9 },
      { key: "hold", label: "Holding cost per unit a year", type: "number", min: 0.0001, max: 1e9 },
      { key: "lead", label: "Lead time", type: "number", min: 0, max: 365, step: 0.5, unit: "days" },
      { key: "safety", label: "Safety stock", type: "number", min: 0, max: 1e12, step: 1 },
      { key: "days", label: "Working days a year", type: "number", min: 1, max: 366, step: 1 },
    ],
  },
  async run(_, o) {
    const D = num(o.demand, "Demand", 1, 1e12);
    const S = num(o.order, "Order cost", 0.01, 1e9);
    const H = num(o.hold, "Holding cost", 0.0001, 1e9);
    const q = Math.sqrt((2 * D * S) / H);
    const rop =
      (D / num(o.days, "Days", 1, 366)) * num(o.lead, "Lead time", 0, 365) + num(o.safety, "Safety stock", 0, 1e12);
    const f = (v: number, dp = 2) =>
      v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
    return {
      primary: { label: "units per order", value: buy(q).toLocaleString("en-US") },
      rows: [
        ["Exact EOQ", f(q, 1)],
        ["Orders a year", f(D / q, 1)],
        ["Days between orders", f((o.days * q) / D, 1)],
        ["Yearly ordering + holding", f((D / q) * S + (q / 2) * H)],
        ["Reorder when stock falls to", buy(rop).toLocaleString("en-US")],
      ],
    };
  },
  examples: [
    {
      name: "12,000 a year",
      input: null,
      expect: (o) =>
        o.primary.value === "775" &&
        row(o, "Orders a year") === "15.5" &&
        row(o, "Yearly ordering + holding") === "1,549.19",
    },
    { name: "reorder point", input: null, expect: (o) => row(o, "Reorder when stock falls to") === "331" },
    {
      name: "edge: no lead time or safety",
      input: null,
      opts: { lead: 0, safety: 0 },
      expect: (o) => row(o, "Reorder when stock falls to") === "0",
    },
    { name: "invalid: 0 holding cost", input: null, opts: { hold: 0 }, error: "Holding cost" },
  ],
});
export default def;
