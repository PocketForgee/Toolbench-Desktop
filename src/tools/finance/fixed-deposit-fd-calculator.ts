import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, d, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; y: number; m: number; days: number; pay: string };

// Indian banks (SBI, HDFC): cumulative deposits compound quarterly; under 6 months they pay simple interest
// (days/365). Quarterly payout pays P·r/4; monthly payout is the quarterly rate discounted to a month,
// P·((1 + r/4)^(1/3) − 1). Cross-checks: SBI FD calculator 1,00,000 at 7% for 1 year → 1,07,185.90; 5 years at 6.5% →
// 1,38,041.98; 120 days at 6% → 1,972.60 interest.
const def = calc<Opt>({
  id: "fixed-deposit-fd-calculator",
  name: "Fixed Deposit (FD) Calculator",
  category: "Finance",
  keywords: ["fd calculator", "fixed deposit", "fd maturity", "fd interest", "term deposit", "bank fd"],
  about:
    "FD maturity and interest the way Indian banks work it out: quarterly compounding, simple interest under 6 months, or a monthly or quarterly payout.",
  options: {
    defaults: { p: 100000, r: 7, y: 1, m: 0, days: 0, pay: "cum" },
    fields: [
      { key: "p", label: "Deposit", type: "number", min: 0 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 20, step: 0.05, unit: "% a year" },
      { key: "y", label: "Years", type: "number", min: 0, max: 10, step: 1 },
      { key: "m", label: "Months", type: "number", min: 0, max: 11, step: 1 },
      { key: "days", label: "Days", type: "number", min: 0, max: 30, step: 1 },
      {
        key: "pay",
        label: "Interest",
        type: "segmented",
        choices: [
          ["cum", "At maturity"],
          ["q", "Paid quarterly"],
          ["mo", "Paid monthly"],
        ],
      },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Deposit");
    const r = rate(o.r, "Interest rate", 0, 20);
    const days =
      count(o.y, "Years", 0, 10) * 365 + count(o.m, "Months", 0, 11) * 30.4167 + count(o.days, "Days", 0, 30);
    if (days < 7) throw new ToolError("Deposits run for at least 7 days.");
    const t = d(days).div(365);
    if (o.pay === "q" || o.pay === "mo") {
      const per = o.pay === "q" ? P.mul(r).div(400) : P.mul(r.div(400).plus(1).pow(d(1).div(3)).minus(1));
      const n = Math.floor((days / 365) * (o.pay === "q" ? 4 : 12));
      return {
        primary: { label: o.pay === "q" ? "every quarter" : "every month", value: money(per) },
        rows: [
          ["Payouts", String(n)],
          ["Interest in all", money(per.mul(n))],
          ["Deposit back at maturity", money(P)],
        ],
      };
    }
    if (o.pay !== "cum") throw new ToolError("Pick how interest is paid.");
    const A = days < 182 ? P.plus(P.mul(r).mul(days).div(36500)) : P.mul(r.div(400).plus(1).pow(t.mul(4)));
    return {
      primary: { label: "at maturity", value: money(A) },
      rows: [
        ["Interest", money(A.minus(P))],
        ["Method", days < 182 ? "simple interest (under 6 months)" : "compounded quarterly"],
      ],
    };
  },
  examples: [
    { name: "SBI: 1 lakh at 7% for 1 year", input: null, expect: (o) => o.primary.value === "107,185.90" },
    { name: "5 years at 6.5%", input: null, opts: { y: 5, r: 6.5 }, expect: (o) => o.primary.value === "138,041.98" },
    {
      name: "edge: 120 days is simple interest",
      input: null,
      opts: { y: 0, m: 4, days: 0, r: 6 },
      expect: (o) => row(o, "Method") === "simple interest (under 6 months)",
    },
    {
      name: "quarterly payout on 1 lakh at 7%",
      input: null,
      opts: { pay: "q" },
      expect: (o) => o.primary.value === "1,750.00" && row(o, "Payouts") === "4",
    },
    { name: "invalid: 3 days", input: null, opts: { y: 0, days: 3 }, error: "at least 7 days" },
  ],
});
export default def;
