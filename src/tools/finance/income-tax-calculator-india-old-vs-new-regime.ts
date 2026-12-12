import { calc, row } from "../_lib/calc";
import { amount, D0, d } from "../_lib/fin";
import { D, money0 } from "../_lib/money";
import { FY, incomeTax, OLD, STD } from "../_lib/tax-in";

type Opt = {
  salary: number;
  other: number;
  age: string;
  c80: number;
  d80: number;
  hra: number;
  home: number;
  nps: number;
  more: number;
};

const CAPS = { c80: 150000, home: 200000, nps: 50000 };

// Both regimes for one year of salary income. New regime: standard deduction 75,000 and no other deductions here.
// Old: standard deduction 50,000, 80C (cap 1.5 lakh), 80D, HRA exemption, home-loan interest s.24(b) (cap 2 lakh),
// NPS 80CCD(1B) (cap 50,000) and any other deductions. Cross-checks (incometax.gov.in calculator, FY2026-27):
// salary 15,00,000, new regime → 97,500; 12,75,000 → 0 (87A rebate); 13,00,000 → 26,000 (marginal relief);
// old regime 10,00,000 with 1.5 lakh 80C → 75,400; new regime 60 lakh salary → 15,78,720 (10% surcharge).
const def = calc<Opt>({
  id: "income-tax-calculator-india-old-vs-new-regime",
  name: "Income Tax Calculator (India, Old vs New Regime)",
  category: "Finance",
  keywords: ["income tax india", "old vs new regime", "tax calculator", "87a rebate", "salary tax", "itr"],
  about: `Income tax on salary for ${FY} under both regimes, with slabs, the 87A rebate, surcharge and 4% cess, and which regime costs less.`,
  region: "IN",
  options: {
    defaults: { salary: 1500000, other: 0, age: "below60", c80: 0, d80: 0, hra: 0, home: 0, nps: 0, more: 0 },
    fields: [
      { key: "salary", label: "Gross salary", type: "number", min: 0, unit: "a year" },
      { key: "other", label: "Other income (interest, rent)", type: "number", min: 0, unit: "a year" },
      {
        key: "age",
        label: "Age",
        type: "segmented",
        choices: [
          ["below60", "Under 60"],
          ["senior", "60–79"],
          ["super", "80+"],
        ],
      },
      { key: "c80", label: "80C (PF, PPF, ELSS, LIC)", type: "number", min: 0, max: 150000 },
      { key: "d80", label: "80D (health insurance)", type: "number", min: 0 },
      { key: "hra", label: "HRA exemption", type: "number", min: 0 },
      { key: "home", label: "Home-loan interest 24(b)", type: "number", min: 0, max: 200000 },
      { key: "nps", label: "NPS 80CCD(1B)", type: "number", min: 0, max: 50000 },
      { key: "more", label: "Other deductions", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const gross = amount(o.salary, "Salary").plus(amount(o.other, "Other income"));
    const sal = amount(o.salary, "Salary");
    const age = (o.age in OLD ? o.age : "below60") as keyof typeof OLD;
    const cap = (v: unknown, what: string, max: number) => D.min(amount(v, what), d(max));
    const ded = cap(o.c80, "80C", CAPS.c80)
      .plus(amount(o.d80, "80D"))
      .plus(amount(o.hra, "HRA exemption"))
      .plus(cap(o.home, "Home-loan interest", CAPS.home))
      .plus(cap(o.nps, "NPS", CAPS.nps))
      .plus(amount(o.more, "Other deductions"));
    const newTaxable = D0(gross.minus(D.min(sal, d(STD.new))));
    const oldTaxable = D0(gross.minus(D.min(sal, d(STD.old))).minus(ded));
    const n = incomeTax(newTaxable, "new");
    const old = incomeTax(oldTaxable, "old", age);
    const diff = old.total.minus(n.total);
    return {
      primary: {
        label: "pay less",
        value: diff.isZero()
          ? "Same either way"
          : diff.gt(0)
            ? `New regime, by ${money0(diff)}`
            : `Old regime, by ${money0(diff.neg())}`,
      },
      rows: [
        ["New regime tax", money0(n.total)],
        ["Old regime tax", money0(old.total)],
        ["New: taxable income", money0(newTaxable)],
        ["Old: taxable income", money0(oldTaxable)],
        ["New: 87A rebate", money0(n.rebate)],
        ["Old: 87A rebate", money0(old.rebate)],
        ["New: surcharge + cess", money0(n.sur.plus(n.cess))],
        ["Old: surcharge + cess", money0(old.sur.plus(old.cess))],
        ["Rules", `${FY}, slabs as in Finance Act 2025`],
      ],
    };
  },
  examples: [
    {
      name: "15 lakh salary: new regime 97,500",
      input: null,
      expect: (o) => row(o, "New regime tax") === "97,500" && o.primary.value.startsWith("New regime"),
    },
    {
      name: "12.75 lakh: nil under the new regime",
      input: null,
      opts: { salary: 1275000 },
      expect: (o) => row(o, "New regime tax") === "0",
    },
    {
      name: "13 lakh: marginal relief",
      input: null,
      opts: { salary: 1300000 },
      expect: (o) => row(o, "New regime tax") === "26,000",
    },
    {
      name: "old regime 10 lakh with 80C",
      input: null,
      opts: { salary: 1000000, c80: 150000 },
      expect: (o) => row(o, "Old regime tax") === "75,400",
    },
    {
      name: "edge: 60 lakh pays 10% surcharge",
      input: null,
      opts: { salary: 6075000 },
      expect: (o) => row(o, "New regime tax") === "1,578,720",
    },
    { name: "invalid: negative salary", input: null, opts: { salary: -1 }, error: "Salary" },
  ],
});
export default def;
