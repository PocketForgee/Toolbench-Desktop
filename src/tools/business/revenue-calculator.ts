import { calc, row } from "../_lib/calc";
import { amount, d } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { units: number; price: number; discount: number; returns: number; cost: number };

// Gross = units × price; net = gross − discounts − returns; gross profit = net − cost of the units kept. Cross-checks:
// 1,200 × 25 → 30,000; 10% discount, 2% returns → 27,000 − 540 = 26,460; at 12 a unit cost, kept 1,176 → profit
// 12,348.
const def = calc<Opt>({
  id: "revenue-calculator",
  name: "Revenue Calculator",
  category: "Business",
  keywords: [
    "revenue calculator",
    "sales revenue",
    "gross revenue",
    "net revenue",
    "units times price",
    "returns and discounts",
  ],
  about:
    "Gross and net sales revenue from units and price, less discounts and returns, with gross profit if you add a unit cost.",
  options: {
    defaults: { units: 1200, price: 25, discount: 0, returns: 0, cost: 0 },
    fields: [
      { key: "units", label: "Units sold", type: "number", min: 0, max: 1e12, step: 1 },
      { key: "price", label: "Price per unit", type: "number", min: 0, max: 1e12 },
      { key: "discount", label: "Average discount", type: "number", min: 0, max: 100, unit: "%" },
      { key: "returns", label: "Returns", type: "number", min: 0, max: 100, unit: "%" },
      { key: "cost", label: "Cost per unit (0 = skip)", type: "number", min: 0, max: 1e12 },
    ],
  },
  async run(_, o) {
    const units = amount(o.units, "Units", 0, 1e12);
    const gross = units.mul(amount(o.price, "Price", 0, 1e12));
    const afterDisc = gross.mul(d(1).minus(amount(o.discount, "Discount", 0, 100).div(100)));
    const r = amount(o.returns, "Returns", 0, 100).div(100);
    const net = afterDisc.mul(d(1).minus(r));
    const cost = amount(o.cost, "Cost", 0, 1e12);
    return {
      primary: { label: "net revenue", value: money(net) },
      rows: [
        ["Gross revenue", money(gross)],
        ["Discounts", money(gross.minus(afterDisc))],
        ["Returns", money(afterDisc.minus(net))],
        ...(cost.gt(0)
          ? [["Gross profit", money(net.minus(units.mul(d(1).minus(r)).mul(cost)))] as [string, string]]
          : []),
      ],
    };
  },
  examples: [
    { name: "1,200 × 25", input: null, expect: (o) => o.primary.value === "30,000.00" },
    {
      name: "10% discount, 2% returns",
      input: null,
      opts: { discount: 10, returns: 2 },
      expect: (o) => o.primary.value === "26,460.00" && row(o, "Returns") === "540.00",
    },
    {
      name: "edge: with unit cost",
      input: null,
      opts: { discount: 10, returns: 2, cost: 12 },
      expect: (o) => row(o, "Gross profit") === "12,348.00",
    },
    { name: "invalid: 150% discount", input: null, opts: { discount: 150 }, error: "Discount" },
  ],
});
export default def;
