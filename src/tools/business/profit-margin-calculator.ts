import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { find: string; cost: number; price: number; margin: number };

// Margin = (price − cost) ÷ price; markup = (price − cost) ÷ cost. Price for a margin = cost ÷ (1 − margin).
// Cross-checks: cost 60, price 100 → margin 40%, markup 66.67%; cost 60 at 25% margin → price 80; a 100% margin is
// impossible.
const def = calc<Opt>({
  id: "profit-margin-calculator",
  name: "Profit Margin Calculator",
  category: "Business",
  keywords: [
    "profit margin",
    "gross margin",
    "margin calculator",
    "selling price from margin",
    "profit percentage",
    "margin vs markup",
  ],
  about:
    "Gross profit margin from cost and price, or the price you need for a target margin, with the matching markup.",
  options: {
    defaults: { find: "margin", cost: 60, price: 100, margin: 25 },
    fields: [
      {
        key: "find",
        label: "Find",
        type: "segmented",
        choices: [
          ["margin", "Margin"],
          ["price", "Price for a margin"],
        ],
      },
      { key: "cost", label: "Cost", type: "number", min: 0, max: 1e12 },
      { key: "price", label: "Selling price", type: "number", min: 0, max: 1e12, when: (o) => o.find !== "price" },
      {
        key: "margin",
        label: "Target margin",
        type: "number",
        min: 0,
        max: 99.99,
        step: 0.01,
        unit: "%",
        when: (o) => o.find === "price",
      },
    ],
  },
  async run(_, o) {
    const cost = amount(o.cost, "Cost", 0, 1e12);
    let price;
    if (o.find === "price") {
      const m = amount(o.margin, "Margin", 0, 99.99).div(100);
      price = cost.div(d(1).minus(m));
    } else price = amount(o.price, "Price", 0, 1e12);
    if (price.lte(0)) throw new ToolError("Price must be more than 0.");
    const profit = price.minus(cost);
    return {
      primary:
        o.find === "price"
          ? { label: "selling price", value: money(price) }
          : { label: "margin", value: pct(profit.div(price).mul(100)) },
      rows: [
        ["Profit", money(profit)],
        ["Margin", pct(profit.div(price).mul(100))],
        ["Markup", cost.gt(0) ? pct(profit.div(cost).mul(100)) : "—"],
        ["Price", money(price)],
      ],
    };
  },
  examples: [
    {
      name: "cost 60, price 100",
      input: null,
      expect: (o) => o.primary.value === "40.00%" && row(o, "Markup") === "66.67%",
    },
    {
      name: "price for 25% margin",
      input: null,
      opts: { find: "price" },
      expect: (o) => o.primary.value === "80.00" && row(o, "Profit") === "20.00",
    },
    { name: "edge: selling at a loss", input: null, opts: { price: 50 }, expect: (o) => o.primary.value === "−20.00%" },
    { name: "invalid: price 0", input: null, opts: { price: 0 }, error: "more than 0" },
  ],
});
export default def;
