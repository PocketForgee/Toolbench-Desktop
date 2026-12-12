import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amortize, amount, count, d, pmt, rate, sum, YEAR_HEAD, yearly } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = {
  price: number;
  down: number;
  r: number;
  years: number;
  tax: number;
  ins: number;
  hoa: number;
  pmi: number;
};

// Monthly PITI = principal and interest (reducing balance) + property tax/12 + insurance/12 + HOA + PMI.
// PMI applies while the down payment is under 20% (Fannie Mae guideline), as a yearly % of the loan; it is shown for
// the first month (it falls away at 78% loan-to-value, which the schedule notes).
// Cross-checks: $400,000, 20% down, 6.5%, 30 years → P&I $2,022.62 (Bankrate); $200,000 loan → $1,264.14; 15 years at
// 6% on $300,000 → $2,531.57.
const def = calc<Opt>({
  id: "mortgage-calculator",
  name: "Mortgage Calculator",
  category: "Finance",
  keywords: ["mortgage", "home loan payment", "piti", "down payment", "pmi", "house payment"],
  about:
    "Monthly house payment with principal and interest, property tax, insurance, HOA fees and PMI when the down payment is under 20%.",
  options: {
    defaults: { price: 400000, down: 20, r: 6.5, years: 30, tax: 4800, ins: 1500, hoa: 0, pmi: 0.5 },
    fields: [
      { key: "price", label: "Home price", type: "number", min: 1 },
      { key: "down", label: "Down payment", type: "number", min: 0, max: 100, unit: "%" },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 30, step: 0.05, unit: "% a year" },
      {
        key: "years",
        label: "Term",
        type: "segmented",
        choices: [
          [10, "10 y"],
          [15, "15 y"],
          [20, "20 y"],
          [25, "25 y"],
          [30, "30 y"],
        ],
      },
      { key: "tax", label: "Property tax", type: "number", min: 0, unit: "a year" },
      { key: "ins", label: "Home insurance", type: "number", min: 0, unit: "a year" },
      { key: "hoa", label: "HOA fees", type: "number", min: 0, unit: "a month" },
      { key: "pmi", label: "PMI (if under 20% down)", type: "number", min: 0, max: 5, step: 0.05, unit: "% a year" },
    ],
  },
  async run(_, o) {
    const price = amount(o.price, "Home price", 1);
    const downPct = rate(o.down, "Down payment", 0, 100);
    const r = rate(o.r, "Interest rate", 0, 30);
    const n = count(Number(o.years), "Term", 1, 40) * 12;
    const L = price.mul(d(100).minus(downPct)).div(100);
    if (L.isZero()) throw new ToolError("With 100% down there is no mortgage.");
    const pi = pmt(L, r.div(1200), n);
    const tax = amount(o.tax, "Property tax").div(12);
    const ins = amount(o.ins, "Insurance").div(12);
    const hoa = amount(o.hoa, "HOA fees");
    const pmi = downPct.lt(20) ? L.mul(rate(o.pmi, "PMI", 0, 5)).div(1200) : d(0);
    const rows = amortize(L, r, n);
    const interest = sum(rows.map((x) => x.interest));
    return {
      primary: { label: "a month, all in", value: money(pi.plus(tax).plus(ins).plus(hoa).plus(pmi)) },
      rows: [
        ["Principal and interest", money(pi)],
        ["Property tax", money(tax)],
        ["Insurance", money(ins)],
        ...(hoa.isZero() ? [] : [["HOA", money(hoa)] as [string, string]]),
        ...(pmi.isZero() ? [] : [["PMI (until 78% loan-to-value)", money(pmi)] as [string, string]]),
        ["Loan", `${money(L)} (${pct(d(100).minus(downPct))} of price)`],
        ["Total interest", money(interest)],
      ],
      table: { caption: "Year by year", head: YEAR_HEAD, rows: yearly(rows, money) },
    };
  },
  examples: [
    {
      name: "Bankrate: $400,000, 20% down, 6.5%, 30 years",
      input: null,
      expect: (o) => row(o, "Principal and interest") === "2,022.62" && o.primary.value === "2,547.62",
    },
    {
      name: "15 years at 6% on a $300,000 loan",
      input: null,
      opts: { price: 375000, down: 20, r: 6, years: 15 as never, tax: 0, ins: 0 },
      expect: (o) => o.primary.value === "2,531.57",
    },
    {
      name: "edge: 10% down adds PMI",
      input: null,
      opts: { down: 10 },
      expect: (o) => row(o, "PMI (until 78% loan-to-value)") === "150.00",
    },
    { name: "invalid: 100% down", input: null, opts: { down: 100 }, error: "no mortgage" },
  ],
});
export default def;
