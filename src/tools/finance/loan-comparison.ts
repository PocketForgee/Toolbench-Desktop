import { calc, row } from "../_lib/calc";
import { amortize, amount, count, pmt, rate, sum } from "../_lib/fin";
import { money } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { p: number; r1: number; y1: number; f1: number; r2: number; y2: number; f2: number };

function cost(P: Dec, r: Dec, years: number, fee: Dec) {
  const n = years * 12;
  const interest = sum(amortize(P, r, n).map((x) => x.interest));
  return { emi: pmt(P, r.div(1200), n), interest, total: P.plus(interest).plus(fee) };
}

// Same EMI formula as the loan calculator; total cost = principal + interest + fees. Cross-checks: 10 lakh at 9% vs
// 9.5% for 20 years → EMIs 8,997.26 and 9,321.31; equal loans cost the same; a fee alone shifts the total by the fee.
const def = calc<Opt>({
  id: "loan-comparison",
  name: "Loan Comparison",
  category: "Finance",
  keywords: ["compare loans", "loan offers", "which loan is cheaper", "interest rate comparison", "processing fee"],
  about: "Two loan offers side by side: EMI, total interest, fees and which one costs less overall.",
  options: {
    defaults: { p: 1000000, r1: 9, y1: 20, f1: 0, r2: 9.5, y2: 20, f2: 0 },
    fields: [
      { key: "p", label: "Loan amount", type: "number", min: 1 },
      { key: "r1", label: "Offer A rate", type: "number", min: 0, max: 50, step: 0.05, unit: "%" },
      { key: "y1", label: "Offer A term", type: "number", min: 1, max: 40, step: 1, unit: "years" },
      { key: "f1", label: "Offer A fees", type: "number", min: 0 },
      { key: "r2", label: "Offer B rate", type: "number", min: 0, max: 50, step: 0.05, unit: "%" },
      { key: "y2", label: "Offer B term", type: "number", min: 1, max: 40, step: 1, unit: "years" },
      { key: "f2", label: "Offer B fees", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Loan amount", 1);
    const a = cost(P, rate(o.r1, "Offer A rate"), count(o.y1, "Offer A term", 1, 40), amount(o.f1, "Offer A fees"));
    const b = cost(P, rate(o.r2, "Offer B rate"), count(o.y2, "Offer B term", 1, 40), amount(o.f2, "Offer B fees"));
    const diff = a.total.minus(b.total);
    return {
      primary: {
        label: "cheaper overall",
        value: diff.isZero()
          ? "Same cost"
          : diff.lt(0)
            ? `Offer A by ${money(diff.neg())}`
            : `Offer B by ${money(diff)}`,
      },
      rows: [
        ["A: EMI", money(a.emi)],
        ["A: interest", money(a.interest)],
        ["A: total cost", money(a.total)],
        ["B: EMI", money(b.emi)],
        ["B: interest", money(b.interest)],
        ["B: total cost", money(b.total)],
      ],
    };
  },
  examples: [
    {
      name: "9% vs 9.5% on 10 lakh for 20 years",
      input: null,
      expect: (o) =>
        row(o, "A: EMI") === "8,997.26" && row(o, "B: EMI") === "9,321.31" && o.primary.value.startsWith("Offer A by"),
    },
    {
      name: "equal offers cost the same",
      input: null,
      opts: { r2: 9 },
      expect: (o) => o.primary.value === "Same cost",
    },
    {
      name: "edge: a fee alone decides",
      input: null,
      opts: { r2: 9, f1: 5000 },
      expect: (o) => o.primary.value === "Offer B by 5,000.00",
    },
    { name: "invalid: term 0", input: null, opts: { y1: 0 }, error: "Offer A term" },
  ],
});
export default def;
