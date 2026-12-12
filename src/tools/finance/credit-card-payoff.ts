import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, d, pmt, rate } from "../_lib/fin";
import { D, money } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { bal: number; apr: number; mode: string; pay: number; months: number };

/** Monthly: interest = balance × APR/12, rounded to the cent (as on a statement); then the payment. */
export function payoff(bal: Dec, apr: Dec, pay: (b: Dec) => Dec, max = 1200) {
  const i = apr.div(1200);
  let interest = d(0);
  for (let m = 1; m <= max; m++) {
    const int = bal.mul(i).toDecimalPlaces(2, D.ROUND_HALF_UP);
    interest = interest.plus(int);
    bal = bal.plus(int);
    const p = D.min(pay(bal), bal);
    if (p.lte(int) && p.lt(bal)) return null;
    bal = bal.minus(p);
    if (bal.isZero()) return { months: m, interest, last: p };
  }
  return null;
}

// Monthly interest at APR/12 is how US cards quote it (daily compounding adds a few cents; CFPB). Cross-checks:
// $5,000 at 18% paying $200 → 32 months and about $1,314 interest (CFPB / Bankrate payoff calculators); paying
// it off in 24 months: PMT 249.62, rounded up to $249.63 so it clears in time; a payment below the monthly interest never pays it off.
const def = calc<Opt>({
  id: "credit-card-payoff",
  name: "Credit Card Payoff",
  category: "Finance",
  keywords: ["credit card payoff", "pay off credit card", "card interest", "apr", "months to pay off", "debt free"],
  about:
    "How long a card balance takes to clear at a fixed monthly payment and what it costs in interest, or the payment that clears it by a date.",
  options: {
    defaults: { bal: 5000, apr: 18, mode: "pay", pay: 200, months: 24 },
    fields: [
      { key: "bal", label: "Balance", type: "number", min: 0 },
      { key: "apr", label: "APR", type: "number", min: 0, max: 60, step: 0.1, unit: "%" },
      {
        key: "mode",
        label: "I know",
        type: "segmented",
        choices: [
          ["pay", "My payment"],
          ["months", "When to be done"],
        ],
      },
      { key: "pay", label: "Monthly payment", type: "number", min: 0, when: (o) => o.mode !== "months" },
      {
        key: "months",
        label: "Pay off in",
        type: "number",
        min: 1,
        step: 1,
        unit: "months",
        when: (o) => o.mode === "months",
      },
    ],
  },
  async run(_, o) {
    const bal = amount(o.bal, "Balance", 0.01);
    const apr = rate(o.apr, "APR", 0, 60);
    if (o.mode === "months") {
      const n = count(o.months, "Months", 1, 600);
      const p = pmt(bal, apr.div(1200), n).toDecimalPlaces(2, D.ROUND_UP);
      const r = payoff(bal, apr, () => p)!;
      return {
        primary: { label: `a month to be done in ${n} months`, value: money(p) },
        rows: [
          ["Total interest", money(r.interest)],
          ["Last payment", money(r.last)],
        ],
      };
    }
    if (o.mode !== "pay") throw new ToolError("Pick what you know.");
    const p = amount(o.pay, "Monthly payment", 0.01);
    const r = payoff(bal, apr, () => p);
    if (!r)
      throw new ToolError(
        `That payment never clears it: the first month's interest alone is ${money(bal.mul(apr).div(1200))}.`,
      );
    return {
      primary: { label: "months to pay off", value: String(r.months) },
      rows: [
        ["Total interest", money(r.interest)],
        ["Total paid", money(bal.plus(r.interest))],
        ["Last payment", money(r.last)],
      ],
    };
  },
  examples: [
    {
      name: "$5,000 at 18% paying $200",
      input: null,
      expect: (o) =>
        o.primary.value === "32" && Math.abs(Number(row(o, "Total interest")!.replace(/,/g, "")) - 1313.96) < 1,
    },
    {
      name: "done in 24 months",
      input: null,
      opts: { mode: "months" },
      expect: (o) => o.primary.value === "249.63" && row(o, "Last payment") === "249.33",
    },
    {
      name: "edge: 0% APR",
      input: null,
      opts: { apr: 0, bal: 1000, pay: 300 },
      expect: (o) => o.primary.value === "4" && row(o, "Last payment") === "100.00",
    },
    { name: "invalid: payment below interest", input: null, opts: { pay: 50 }, error: "never clears it" },
  ],
});
export default def;
