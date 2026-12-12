import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amortize, amount, count, d, pmt, rate, sum } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; years: number; lump: number; at: number; monthly: number };

// Prepayments go straight to principal; the instalment stays the same, so the loan ends sooner (the usual bank
// default, "reduce tenure"). Cross-checks: no prepayment equals the plain schedule (10 lakh, 10%, 20 years: interest
// 13,16,051.95 = unrounded EMI × 240 − 10 lakh); a prepayment equal to the balance
// closes the loan that month; 0% interest saves no interest.
const def = calc<Opt>({
  id: "loan-prepayment-calculator",
  name: "Loan Prepayment Calculator",
  category: "Finance",
  keywords: ["loan prepayment", "part payment", "foreclosure", "extra emi", "pay off loan early", "interest saved"],
  about:
    "How much interest and how many months a one-time part payment, or a little extra every month, saves on a loan (same EMI, shorter loan).",
  options: {
    defaults: { p: 1000000, r: 10, years: 20, lump: 100000, at: 12, monthly: 0 },
    fields: [
      { key: "p", label: "Loan amount", type: "number", min: 1 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 50, step: 0.05, unit: "% a year" },
      { key: "years", label: "Term", type: "number", min: 1, max: 40, step: 1, unit: "years" },
      { key: "lump", label: "One-time prepayment", type: "number", min: 0 },
      { key: "at", label: "Paid after EMI number", type: "number", min: 1, step: 1 },
      { key: "monthly", label: "Extra every month", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Loan amount", 1);
    const r = rate(o.r);
    const n = count(o.years, "Years", 1, 40) * 12;
    const lump = amount(o.lump, "Prepayment");
    const at = count(o.at, "EMI number", 1, n);
    const extra = amount(o.monthly, "Extra every month");
    const base = amortize(P, r, n);
    const fast = amortize(P, r, n, (m) => (m === at ? lump : d(0)).plus(extra));
    const i0 = sum(base.map((x) => x.interest));
    const i1 = sum(fast.map((x) => x.interest));
    if (fast.length > base.length) throw new ToolError("The schedule couldn't close.");
    const saved = base.length - fast.length;
    return {
      primary: { label: "interest saved", value: money(i0.minus(i1)) },
      rows: [
        ["Months saved", `${saved} (${Math.floor(saved / 12)} y ${saved % 12} m)`],
        ["Loan now ends after", `${fast.length} EMIs`],
        ["EMI (unchanged)", money(pmt(P, r.div(1200), n))],
        ["Interest without prepaying", money(i0)],
        ["Interest with prepaying", money(i1)],
      ],
    };
  },
  examples: [
    {
      name: "1 lakh after the 12th EMI on 10 lakh, 10%, 20 years",
      input: null,
      expect: (o) =>
        row(o, "Interest without prepaying") === "1,316,051.95" &&
        Number(row(o, "Loan now ends after")!.split(" ")[0]) < 240,
    },
    {
      name: "no prepayment saves nothing",
      input: null,
      opts: { lump: 0 },
      expect: (o) => o.primary.value === "0.00" && row(o, "Months saved")!.startsWith("0 "),
    },
    {
      name: "edge: paying it all off at once",
      input: null,
      opts: { p: 120000, r: 12, years: 1, lump: 1e9, at: 1 },
      expect: (o) => row(o, "Loan now ends after") === "1 EMIs",
    },
    { name: "invalid: EMI number past the end", input: null, opts: { at: 500 }, error: "EMI number" },
  ],
});
export default def;
