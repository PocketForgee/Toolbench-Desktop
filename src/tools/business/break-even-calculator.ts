import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount } from "../_lib/fin";
import { money, money0, pct } from "../_lib/money";

type Opt = { fixed: number; price: number; variable: number; target: number };

// Break-even units = fixed costs ÷ (price − variable cost per unit); with a target profit, (fixed + target) ÷
// contribution. Cross-checks: fixed 10,000, price 50, variable 30 → 500 units, 25,000 revenue; target 5,000 → 750
// units; contribution margin 40%.
const def = calc<Opt>({
  id: "break-even-calculator",
  name: "Break-even Calculator",
  category: "Business",
  keywords: [
    "break even",
    "break-even point",
    "contribution margin",
    "units to break even",
    "cvp analysis",
    "target profit units",
  ],
  about:
    "How many units you must sell to cover fixed costs, and to reach a target profit, from price and variable cost.",
  options: {
    defaults: { fixed: 10000, price: 50, variable: 30, target: 0 },
    fields: [
      { key: "fixed", label: "Fixed costs", type: "number", min: 0, max: 1e13 },
      { key: "price", label: "Price per unit", type: "number", min: 0, max: 1e12 },
      { key: "variable", label: "Variable cost per unit", type: "number", min: 0, max: 1e12 },
      { key: "target", label: "Target profit", type: "number", min: 0, max: 1e13 },
    ],
  },
  async run(_, o) {
    const fixed = amount(o.fixed, "Fixed costs");
    const price = amount(o.price, "Price", 0, 1e12);
    const cm = price.minus(amount(o.variable, "Variable cost", 0, 1e12));
    if (cm.lte(0)) throw new ToolError("The price must be above the variable cost, or you never break even.");
    const units = fixed.div(cm).ceil();
    const target = amount(o.target, "Target profit");
    const tUnits = fixed.plus(target).div(cm).ceil();
    return {
      primary: { label: "units to break even", value: money0(units) },
      rows: [
        ["Break-even revenue", money(fixed.div(cm).mul(price))],
        ["Contribution per unit", money(cm)],
        ["Contribution margin", pct(cm.div(price).mul(100))],
        ...(target.gt(0)
          ? ([
              ["Units for the target", money0(tUnits)],
              ["Revenue for the target", money(tUnits.mul(price))],
            ] as [string, string][])
          : []),
      ],
    };
  },
  examples: [
    {
      name: "fixed 10,000, 50 − 30",
      input: null,
      expect: (o) =>
        o.primary.value === "500" &&
        row(o, "Break-even revenue") === "25,000.00" &&
        row(o, "Contribution margin") === "40.00%",
    },
    {
      name: "target profit 5,000",
      input: null,
      opts: { target: 5000 },
      expect: (o) => row(o, "Units for the target") === "750",
    },
    {
      name: "edge: rounds units up",
      input: null,
      opts: { fixed: 1000, price: 7, variable: 4 },
      expect: (o) => o.primary.value === "334",
    },
    { name: "invalid: price under cost", input: null, opts: { variable: 60 }, error: "never break even" },
  ],
});
export default def;
