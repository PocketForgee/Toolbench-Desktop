import { fmtMoney } from "../../core/format";
import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { amount: number; rate: number; years: number };

/**
 * Reducing-balance EMI: E = P·r·(1+r)^n / ((1+r)^n − 1), r = annual rate / 12 / 100, n = months.
 * Source: RBI / standard amortisation formula. Reference check: P = 10,00,000, 10% p.a., 20 years → 9,650.22.
 * Money is rounded to paise only for display; the schedule closes the final balance to exactly 0.
 */
export function emi(p: number, annualRate: number, months: number) {
  const r = annualRate / 1200;
  if (r === 0) return p / months;
  const f = Math.pow(1 + r, months);
  return (p * r * f) / (f - 1);
}

export function schedule(p: number, annualRate: number, months: number) {
  const e = emi(p, annualRate, months);
  const r = annualRate / 1200;
  const years: { year: number; principal: number; interest: number; balance: number }[] = [];
  let bal = p;
  for (let m = 1; m <= months; m++) {
    const interest = bal * r;
    const principal = m === months ? bal : e - interest;
    bal -= principal;
    const y = Math.ceil(m / 12);
    const row = years[y - 1] ?? (years[y - 1] = { year: y, principal: 0, interest: 0, balance: 0 });
    row.principal += principal;
    row.interest += interest;
    row.balance = Math.max(0, bal);
  }
  return { emi: e, years };
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "emi-calculator",
  name: "EMI Calculator",
  category: "Finance",
  template: "calculator",
  keywords: ["emi", "loan", "instalment", "installment", "home loan", "car loan", "mortgage", "interest"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about: "Monthly instalment, total interest and the full schedule.",
  options: {
    defaults: { amount: 1000000, rate: 10, years: 20 },
    fields: [
      { key: "amount", label: "Loan amount", type: "number", min: 1 },
      { key: "rate", label: "Interest rate", type: "number", min: 0, max: 50, step: 0.05, unit: "% a year" },
      { key: "years", label: "Tenure", type: "number", min: 0.5, max: 40, step: 0.5, unit: "years" },
    ],
  },
  async run(_, { amount, rate, years }) {
    if (!(amount > 0)) throw new ToolError("Enter a loan amount above 0.");
    if (!(rate >= 0 && rate <= 50)) throw new ToolError("Enter an interest rate from 0 to 50%.");
    const months = Math.round(years * 12);
    if (!(months >= 1 && months <= 480)) throw new ToolError("Enter a tenure from 1 month to 40 years.");
    const s = schedule(amount, rate, months);
    const total = s.emi * months;
    return {
      primary: { label: `a month for ${months} months`, value: fmtMoney(s.emi) },
      rows: [
        ["Total interest", fmtMoney(total - amount)],
        ["Total to pay", fmtMoney(total)],
      ],
      table: {
        caption: "Year by year",
        head: ["Year", "Principal", "Interest", "Balance"],
        rows: s.years.map((y) => [String(y.year), fmtMoney(y.principal), fmtMoney(y.interest), fmtMoney(y.balance)]),
      },
    };
  },
  examples: [
    { name: "reference: 10 lakh, 10%, 20 years", input: null, expect: (o) => o.primary.value === "9,650.22" },
    {
      name: "edge: 0% interest splits evenly",
      input: null,
      opts: { amount: 1200, rate: 0, years: 1 },
      expect: (o) => o.primary.value === "100.00" && o.rows![0]![1] === "0.00",
    },
    {
      name: "edge: one month",
      input: null,
      opts: { amount: 1000, rate: 12, years: 1 / 12 },
      expect: (o) => o.primary.value === "1,010.00",
    },
    { name: "invalid: zero amount", input: null, opts: { amount: 0 }, error: "loan amount" },
    { name: "invalid: empty tenure", input: null, opts: { years: NaN }, error: "tenure" },
  ],
};
export default def;
