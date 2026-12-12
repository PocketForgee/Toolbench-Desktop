import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amortize, amount, count, D0, pmt, rate, sum } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { price: number; down: number; trade: number; tax: number; fees: number; r: number; n: number };

// Financed = price − trade-in − down + sales tax on (price − trade-in) + fees (most US states tax the difference; in
// India set tax to 0 as GST is in the price). Cross-checks: $30,000 at 5% for 60 months, nothing else → $566.14
// (Edmunds); ₹8,00,000 at 9% for 60 months → ₹16,606.68; 0% splits evenly.
const def = calc<Opt>({
  id: "car-loan-calculator",
  name: "Car Loan Calculator",
  category: "Finance",
  keywords: ["car loan", "auto loan", "vehicle emi", "car payment", "trade in", "car finance"],
  about: "Monthly car payment from the price, down payment, trade-in, sales tax and fees, with the total interest.",
  options: {
    defaults: { price: 30000, down: 0, trade: 0, tax: 0, fees: 0, r: 5, n: 60 },
    fields: [
      { key: "price", label: "Car price", type: "number", min: 1 },
      { key: "down", label: "Down payment", type: "number", min: 0 },
      { key: "trade", label: "Trade-in value", type: "number", min: 0 },
      { key: "tax", label: "Sales tax", type: "number", min: 0, max: 30, step: 0.1, unit: "%" },
      { key: "fees", label: "Fees added to the loan", type: "number", min: 0 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 40, step: 0.05, unit: "% a year" },
      {
        key: "n",
        label: "Term",
        type: "segmented",
        choices: [
          [36, "36"],
          [48, "48"],
          [60, "60"],
          [72, "72"],
          [84, "84 months"],
        ],
      },
    ],
  },
  async run(_, o) {
    const price = amount(o.price, "Car price", 1);
    const trade = amount(o.trade, "Trade-in");
    const down = amount(o.down, "Down payment");
    const taxable = D0(price.minus(trade));
    const tax = taxable.mul(rate(o.tax, "Sales tax", 0, 30)).div(100);
    const L = price.minus(trade).minus(down).plus(tax).plus(amount(o.fees, "Fees"));
    if (L.lte(0)) throw new ToolError("The down payment and trade-in cover the price: nothing to borrow.");
    const n = count(Number(o.n), "Term", 1, 120);
    const r = rate(o.r, "Interest rate", 0, 40);
    const interest = sum(amortize(L, r, n).map((x) => x.interest));
    return {
      primary: { label: `a month for ${n} months`, value: money(pmt(L, r.div(1200), n)) },
      rows: [
        ["Amount financed", money(L)],
        ["Sales tax", money(tax)],
        ["Total interest", money(interest)],
        ["Total cost of the car", money(down.plus(trade).plus(L).plus(interest))],
      ],
    };
  },
  examples: [
    { name: "Edmunds: $30,000 at 5% for 60 months", input: null, expect: (o) => o.primary.value === "566.14" },
    {
      name: "₹8 lakh at 9% for 60 months",
      input: null,
      opts: { price: 800000, r: 9 },
      expect: (o) => o.primary.value === "16,606.68",
    },
    {
      name: "edge: tax on price less trade-in",
      input: null,
      opts: { trade: 10000, tax: 6 },
      expect: (o) => row(o, "Sales tax") === "1,200.00" && row(o, "Amount financed") === "21,200.00",
    },
    { name: "invalid: down covers it", input: null, opts: { down: 30000 }, error: "nothing to borrow" },
  ],
});
export default def;
