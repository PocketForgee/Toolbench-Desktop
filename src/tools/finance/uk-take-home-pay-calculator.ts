import { calc, row } from "../_lib/calc";
import { amount, D0, d, rate } from "../_lib/fin";
import { D, money } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { salary: number; pension: number; period: string };

// 2026/27, England, Wales and Northern Ireland (Scotland has its own bands). HMRC: personal allowance £12,570, reduced
// by £1 for every £2 over £100,000; basic 20% on the first £37,700 taxed, higher 40% to £125,140, additional 45%.
// Class 1 employee NI: 8% from £12,570 to £50,270, 2% above. Pension by salary sacrifice comes off before both.
export function ukTax(gross: Dec) {
  const pa = D0(d(12570).minus(D0(gross.minus(100000)).div(2).floor()));
  const t = D0(gross.minus(pa));
  const band = (lo: number, hi: number, r: number) =>
    D0(D.min(t, d(hi)).minus(lo))
      .mul(r)
      .div(100);
  const tax = band(0, 37700, 20)
    .plus(band(37700, 125140, 40))
    .plus(band(125140, 1e15, 45));
  const ni = D0(D.min(gross, d(50270)).minus(12570))
    .mul(8)
    .div(100)
    .plus(D0(gross.minus(50270)).mul(2).div(100));
  return { pa, tax, ni };
}

// Cross-checks (HMRC / GOV.UK estimate): £30,000 → tax £3,486.00, NI £1,394.40, take-home £25,119.60;
// £50,000 → £7,486.00, £2,994.40, £39,519.60; £120,000 → allowance £2,570, tax £39,432.00, NI £4,410.60.
const def = calc<Opt>({
  id: "uk-take-home-pay-calculator",
  name: "UK Take-home Pay Calculator",
  category: "Finance",
  keywords: ["uk take home pay", "salary after tax uk", "paye", "national insurance", "net pay uk", "income tax uk"],
  about:
    "Take-home pay from a UK salary for 2026/27: income tax with the tapered personal allowance, employee National Insurance and salary-sacrifice pension.",
  region: "UK",
  options: {
    defaults: { salary: 30000, pension: 0, period: "month" },
    fields: [
      { key: "salary", label: "Salary", type: "number", min: 0, unit: "a year" },
      { key: "pension", label: "Pension (salary sacrifice)", type: "number", min: 0, max: 100, step: 0.5, unit: "%" },
      {
        key: "period",
        label: "Show",
        type: "segmented",
        choices: [
          ["year", "Year"],
          ["month", "Month"],
          ["week", "Week"],
        ],
      },
    ],
  },
  async run(_, o) {
    const salary = amount(o.salary, "Salary");
    const pension = salary.mul(rate(o.pension, "Pension", 0, 100)).div(100);
    const gross = salary.minus(pension);
    const { pa, tax, ni } = ukTax(gross);
    const net = gross.minus(tax).minus(ni);
    const per = o.period === "week" ? 52 : o.period === "year" ? 1 : 12;
    return {
      primary: {
        label: `take-home a ${o.period === "week" ? "week" : o.period === "year" ? "year" : "month"}`,
        value: `£${money(net.div(per))}`,
      },
      rows: [
        ["Take-home a year", `£${money(net)}`],
        ["Income tax", `£${money(tax)}`],
        ["National Insurance", `£${money(ni)}`],
        ["Pension", `£${money(pension)}`],
        ["Personal allowance", `£${money(pa)}`],
      ],
    };
  },
  examples: [
    {
      name: "£30,000",
      input: null,
      expect: (o) =>
        row(o, "Income tax") === "£3,486.00" &&
        row(o, "National Insurance") === "£1,394.40" &&
        row(o, "Take-home a year") === "£25,119.60",
    },
    {
      name: "£50,000",
      input: null,
      opts: { salary: 50000 },
      expect: (o) => row(o, "Take-home a year") === "£39,519.60",
    },
    {
      name: "£120,000 tapers the allowance",
      input: null,
      opts: { salary: 120000 },
      expect: (o) =>
        row(o, "Personal allowance") === "£2,570.00" &&
        row(o, "Income tax") === "£39,432.00" &&
        row(o, "National Insurance") === "£4,410.60",
    },
    {
      name: "edge: under the allowance",
      input: null,
      opts: { salary: 12000, period: "year" },
      expect: (o) => o.primary.value === "£12,000.00",
    },
    { name: "invalid: negative salary", input: null, opts: { salary: -5 }, error: "Salary" },
  ],
});
export default def;
