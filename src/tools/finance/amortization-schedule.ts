import { calc, row } from "../_lib/calc";
import { amortize, amount, count, rate, sum } from "../_lib/fin";
import { addMonths, iso, parseDate, today } from "../_lib/dates";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; years: number; start: string };

// Every month: interest = balance × rate/12; principal = instalment − interest; the last month clears the balance to 0.
// Cross-checks: 1,00,000 at 12% for 1 year: month 1 interest 1,000.00, principal 7,884.88 (any bank schedule);
// $200,000 at 6.5% for 30 years: month 1 interest $1,083.33, principal $180.80 (Bankrate); total interest $255,088.98 on
// the unrounded payment (paying the rounded $1,264.14 each month adds a few cents to the last payment).
const def = calc<Opt>({
  id: "amortization-schedule",
  name: "Amortization Schedule",
  category: "Finance",
  keywords: [
    "amortization schedule",
    "loan schedule",
    "emi schedule",
    "repayment table",
    "principal and interest",
    "export csv",
  ],
  about: "Every payment of a loan, month by month: interest, principal and the balance left. Save it as CSV.",
  options: {
    defaults: { p: 100000, r: 12, years: 1, start: today() },
    fields: [
      { key: "p", label: "Loan amount", type: "number", min: 1 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 50, step: 0.05, unit: "% a year" },
      { key: "years", label: "Term", type: "number", min: 1, max: 40, step: 1, unit: "years" },
      { key: "start", label: "First payment", type: "date" },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Loan amount", 1);
    const n = count(o.years, "Years", 1, 40) * 12;
    const t0 = parseDate(o.start, "first payment date");
    const rows = amortize(P, rate(o.r), n);
    return {
      primary: { label: "a month", value: money(rows[0]!.pay) },
      rows: [
        ["Payments", String(rows.length)],
        ["Total interest", money(sum(rows.map((x) => x.interest)))],
        ["Last payment", iso(addMonths(t0, rows.length - 1))],
      ],
      table: {
        caption: "Every payment",
        head: ["No.", "Date", "Payment", "Interest", "Principal", "Balance"],
        rows: rows.map((x) => [
          String(x.m),
          iso(addMonths(t0, x.m - 1)),
          money(x.pay),
          money(x.interest),
          money(x.principal),
          money(x.balance),
        ]),
      },
    };
  },
  examples: [
    {
      name: "1 lakh at 12%, 1 year: first row",
      input: null,
      opts: { start: "2027-01-05" },
      expect: (o) =>
        o.table!.rows[0]!.join("|") === "1|2027-01-05|8,884.88|1,000.00|7,884.88|92,115.12" &&
        o.table!.rows[11]![5] === "0.00",
    },
    {
      name: "Bankrate: $200,000 at 6.5% for 30 years",
      input: null,
      opts: { p: 200000, r: 6.5, years: 30, start: "2027-01-01" },
      expect: (o) => row(o, "Total interest") === "255,088.98" && o.table!.rows[0]![3] === "1,083.33",
    },
    {
      name: "edge: last payment date",
      input: null,
      opts: { start: "2027-01-31" },
      expect: (o) => row(o, "Last payment") === "2027-12-31" && o.table!.rows[1]![1] === "2027-02-28",
    },
    { name: "invalid: 50 years", input: null, opts: { years: 50 }, error: "from 1 to 40" },
  ],
});
export default def;
