import { calc, row } from "../_lib/calc";
import { amount, d, rate } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { price: number; off: number; extra: number; tax: number };

// Sale price = price × (1 − off) × (1 − extra), then sales tax on the sale price. Cross-checks: 2,000 at 25% off →
// 1,500.00; 20% then 10% more → 1,440.00 (28% in all, not 30%); 0% off is the price.
const def = calc<Opt>({
  id: "discount-calculator",
  name: "Discount Calculator",
  category: "Finance",
  keywords: ["discount", "percent off", "sale price", "how much do i save", "extra discount", "price after discount"],
  about: "The price after a discount, with an optional extra discount on top and tax, and how much you save.",
  options: {
    defaults: { price: 2000, off: 25, extra: 0, tax: 0 },
    fields: [
      { key: "price", label: "Price", type: "number", min: 0 },
      { key: "off", label: "Discount", type: "number", min: 0, max: 100, unit: "%" },
      { key: "extra", label: "Extra discount on top", type: "number", min: 0, max: 100, unit: "%" },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.5, unit: "%" },
    ],
  },
  async run(_, o) {
    const price = amount(o.price, "Price");
    const keep = d(1)
      .minus(rate(o.off, "Discount", 0, 100).div(100))
      .mul(d(1).minus(rate(o.extra, "Extra discount", 0, 100).div(100)));
    const sale = price.mul(keep);
    const tax = sale.mul(rate(o.tax, "Tax", 0, 100)).div(100);
    return {
      primary: { label: "you pay", value: money(sale.plus(tax)) },
      rows: [
        ["You save", money(price.minus(sale))],
        ["Discount in all", pct(d(1).minus(keep).mul(100))],
        ["Price after discount", money(sale)],
        ["Tax", money(tax)],
      ],
    };
  },
  examples: [
    {
      name: "25% off 2,000",
      input: null,
      expect: (o) => o.primary.value === "1,500.00" && row(o, "You save") === "500.00",
    },
    {
      name: "20% then 10% more is 28%",
      input: null,
      opts: { off: 20, extra: 10 },
      expect: (o) => o.primary.value === "1,440.00" && row(o, "Discount in all") === "28.00%",
    },
    {
      name: "edge: no discount, with tax",
      input: null,
      opts: { off: 0, tax: 10 },
      expect: (o) => o.primary.value === "2,200.00",
    },
    { name: "invalid: 120% off", input: null, opts: { off: 120 }, error: "Discount" },
  ],
});
export default def;
