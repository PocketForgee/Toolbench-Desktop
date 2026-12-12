import { calc, row } from "../_lib/calc";
import { amount, d } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { cost: number; markup: number; qty: number };

// Price = cost × (1 + markup); margin = markup ÷ (1 + markup). Cross-checks: cost 60, 50% markup → price 90, margin
// 33.33%; 100% markup → 50% margin; 10 units → profit 300.
const def = calc<Opt>({
  id: "markup-calculator",
  name: "Markup Calculator",
  category: "Business",
  keywords: [
    "markup calculator",
    "markup percentage",
    "cost plus pricing",
    "retail markup",
    "keystone pricing",
    "selling price from cost",
  ],
  about: "Selling price from cost and markup, with the profit and the margin that markup really gives.",
  options: {
    defaults: { cost: 60, markup: 50, qty: 1 },
    fields: [
      { key: "cost", label: "Cost", type: "number", min: 0, max: 1e12 },
      { key: "markup", label: "Markup", type: "number", min: 0, max: 100000, step: 0.01, unit: "%" },
      { key: "qty", label: "Units", type: "number", min: 1, max: 1e9, step: 1 },
    ],
  },
  async run(_, o) {
    const cost = amount(o.cost, "Cost", 0, 1e12);
    const mk = amount(o.markup, "Markup", 0, 100000).div(100);
    const price = cost.mul(d(1).plus(mk));
    const q = amount(o.qty, "Units", 1, 1e9);
    return {
      primary: { label: "selling price", value: money(price) },
      rows: [
        ["Profit per unit", money(price.minus(cost))],
        ["Margin", pct(mk.div(d(1).plus(mk)).mul(100))],
        ...(q.gt(1)
          ? ([
              ["Revenue", money(price.mul(q))],
              ["Profit", money(price.minus(cost).mul(q))],
            ] as [string, string][])
          : []),
      ],
    };
  },
  examples: [
    {
      name: "cost 60, 50% markup",
      input: null,
      expect: (o) => o.primary.value === "90.00" && row(o, "Margin") === "33.33%",
    },
    { name: "keystone 100%", input: null, opts: { markup: 100 }, expect: (o) => row(o, "Margin") === "50.00%" },
    { name: "edge: 10 units", input: null, opts: { qty: 10 }, expect: (o) => row(o, "Profit") === "300.00" },
    { name: "invalid: negative cost", input: null, opts: { cost: -1 }, error: "Cost" },
  ],
});
export default def;
