import { calc, row } from "../_lib/calc";
import { amount, count, d, rate, sum } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { pay: number; r: number; months: number };

// Indian banks compound RDs quarterly; each instalment grows for the months it stays: A = Σ R(1 + r/400)^(k/3),
// k = n … 1. Equals the banks' published formula M = R[(1+i)^n − 1] / (1 − (1+i)^(−1/3)), i = r/400, n in quarters
// (SBI, Post Office). Cross-checks: 1,000 a month for 12 months at 7% → 12,462.13 (both forms agree); 0% sums;
// 5,000 for 60 months at 6.5% → 3,54,954.10 by the formula.
const def = calc<Opt>({
  id: "recurring-deposit-rd-calculator",
  name: "Recurring Deposit (RD) Calculator",
  category: "Finance",
  keywords: ["rd calculator", "recurring deposit", "rd maturity", "post office rd", "monthly deposit", "rd interest"],
  about:
    "RD maturity for a fixed monthly deposit, compounded quarterly the way Indian banks and the Post Office calculate it.",
  options: {
    defaults: { pay: 1000, r: 7, months: 12 },
    fields: [
      { key: "pay", label: "Every month", type: "number", min: 0 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 20, step: 0.05, unit: "% a year" },
      { key: "months", label: "For", type: "number", min: 6, max: 120, step: 1, unit: "months" },
    ],
  },
  async run(_, o) {
    const R = amount(o.pay, "Monthly deposit");
    const i = rate(o.r, "Interest rate", 0, 20).div(400);
    const n = count(o.months, "Months", 6, 120);
    const parts = Array.from({ length: n }, (_, k) => R.mul(i.plus(1).pow(d(n - k).div(3))));
    const A = sum(parts);
    return {
      primary: { label: "at maturity", value: money(A) },
      rows: [
        ["You deposit", money(R.mul(n))],
        ["Interest", money(A.minus(R.mul(n)))],
      ],
    };
  },
  examples: [
    {
      name: "1,000 a month, 12 months, 7%",
      input: null,
      expect: (o) => o.primary.value === "12,462.13" && row(o, "Interest") === "462.13",
    },
    {
      name: "5,000 for 60 months at 6.5%",
      input: null,
      opts: { pay: 5000, months: 60, r: 6.5 },
      expect: (o) => o.primary.value === "354,954.10",
    },
    { name: "edge: 0% sums the deposits", input: null, opts: { r: 0 }, expect: (o) => o.primary.value === "12,000.00" },
    { name: "invalid: 3 months", input: null, opts: { months: 3 }, error: "from 6 to 120" },
  ],
});
export default def;
