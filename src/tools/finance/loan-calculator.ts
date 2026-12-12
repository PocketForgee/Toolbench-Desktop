import { calc, row } from "../_lib/calc";
import { amortize, amount, count, pmt, rate, sum, YEAR_HEAD, yearly } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; n: number; unit: string };

// Reducing-balance instalment E = P·i(1+i)^n/((1+i)^n − 1), i = rate/12. Cross-checks: 10,00,000 at 10% for 20 years →
// 9,650.22 (SBI home loan EMI calculator); 1,00,000 at 12% for 12 months → 8,884.88; $200,000 at 6.5% for 30 years →
// $1,264.14 (CFPB / Bankrate). Rounding: the instalment is shown to 2 decimals; totals add the unrounded schedule.
const def = calc<Opt>({
  id: "loan-calculator",
  name: "Loan Calculator",
  category: "Finance",
  keywords: ["loan calculator", "monthly payment", "personal loan", "loan interest", "repayment", "instalment"],
  about: "Monthly payment, total interest and a year-by-year schedule for any loan on a reducing balance.",
  options: {
    defaults: { p: 100000, r: 12, n: 12, unit: "m" },
    fields: [
      { key: "p", label: "Loan amount", type: "number", min: 1 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 50, step: 0.05, unit: "% a year" },
      { key: "n", label: "Term", type: "number", min: 1, step: 1 },
      {
        key: "unit",
        label: "Term in",
        type: "segmented",
        choices: [
          ["m", "Months"],
          ["y", "Years"],
        ],
      },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Loan amount", 1);
    const r = rate(o.r);
    const n = o.unit === "y" ? count(o.n, "Years", 1, 40) * 12 : count(o.n, "Months", 1, 480);
    const rows = amortize(P, r, n);
    const interest = sum(rows.map((x) => x.interest));
    return {
      primary: { label: `a month for ${n} months`, value: money(pmt(P, r.div(1200), n)) },
      rows: [
        ["Total interest", money(interest)],
        ["Total to pay", money(P.plus(interest))],
      ],
      table: { caption: "Year by year", head: YEAR_HEAD, rows: yearly(rows, money) },
    };
  },
  examples: [
    {
      name: "1 lakh at 12% for 12 months",
      input: null,
      expect: (o) => o.primary.value === "8,884.88" && row(o, "Total interest") === "6,618.55",
    },
    {
      name: "SBI: 10 lakh at 10% for 20 years",
      input: null,
      opts: { p: 1000000, r: 10, n: 20, unit: "y" },
      expect: (o) => o.primary.value === "9,650.22",
    },
    {
      name: "Bankrate: $200,000 at 6.5% for 30 years",
      input: null,
      opts: { p: 200000, r: 6.5, n: 30, unit: "y" },
      expect: (o) => o.primary.value === "1,264.14" && o.table!.rows.length === 30,
    },
    {
      name: "edge: 0% splits evenly",
      input: null,
      opts: { p: 1200, r: 0 },
      expect: (o) => o.primary.value === "100.00" && row(o, "Total interest") === "0.00",
    },
    { name: "invalid: 600 months", input: null, opts: { n: 600 }, error: "from 1 to 480" },
  ],
});
export default def;
