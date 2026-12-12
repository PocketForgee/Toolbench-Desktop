import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, d, D0, pmt, rate } from "../_lib/fin";
import { D, money } from "../_lib/money";

type Opt = {
  income: number;
  debts: number;
  down: number;
  r: number;
  years: number;
  extras: number;
  front: number;
  back: number;
};

// The 28/36 rule (Fannie Mae / CFPB guidance): housing ≤ 28% of gross monthly income, all debts ≤ 36%.
// Max loan = max principal-and-interest payment ÷ (payment per unit borrowed). Cross-checks: $8,000 a month, no debts,
// 6.5%, 30 years, no taxes → $2,240 → loan $354,392.24 (2,240 / 0.00632068…); debts lower the limit by the 36% rule;
// 0% interest: loan = payment × months.
const def = calc<Opt>({
  id: "home-affordability-calculator",
  name: "Home Affordability Calculator",
  category: "Finance",
  keywords: [
    "how much house can i afford",
    "home affordability",
    "28/36 rule",
    "debt to income",
    "max mortgage",
    "home budget",
  ],
  about:
    "The home price your income supports by the 28/36 rule: housing up to 28% of gross income, all debts up to 36%.",
  options: {
    defaults: { income: 8000, debts: 0, down: 60000, r: 6.5, years: 30, extras: 0, front: 28, back: 36 },
    fields: [
      { key: "income", label: "Gross income", type: "number", min: 0, unit: "a month" },
      { key: "debts", label: "Other debt payments", type: "number", min: 0, unit: "a month" },
      { key: "down", label: "Down payment saved", type: "number", min: 0 },
      { key: "r", label: "Mortgage rate", type: "number", min: 0, max: 30, step: 0.05, unit: "%" },
      {
        key: "years",
        label: "Term",
        type: "segmented",
        choices: [
          [15, "15 y"],
          [20, "20 y"],
          [30, "30 y"],
        ],
      },
      { key: "extras", label: "Tax, insurance and HOA", type: "number", min: 0, unit: "a month" },
      { key: "front", label: "Housing limit", type: "number", min: 1, max: 60, unit: "% of income" },
      { key: "back", label: "All-debts limit", type: "number", min: 1, max: 70, unit: "% of income" },
    ],
  },
  async run(_, o) {
    const inc = amount(o.income, "Income");
    const cap = D.min(
      inc.mul(rate(o.front, "Housing limit", 1, 60)).div(100),
      inc
        .mul(rate(o.back, "All-debts limit", 1, 70))
        .div(100)
        .minus(amount(o.debts, "Debt payments")),
    );
    const pi = D0(cap.minus(amount(o.extras, "Tax and insurance")));
    if (pi.isZero()) throw new ToolError("Debts and housing costs already use up the limit.");
    const n = count(Number(o.years), "Term", 1, 40) * 12;
    const loan = pi.div(pmt(d(1), rate(o.r, "Rate", 0, 30).div(1200), n));
    const down = amount(o.down, "Down payment");
    return {
      primary: { label: "home price you can afford", value: money(loan.plus(down)) },
      rows: [
        ["Mortgage", money(loan)],
        ["Principal and interest", `${money(pi)} a month`],
        ["Housing payment limit", `${money(cap)} a month`],
      ],
    };
  },
  examples: [
    {
      name: "$8,000 a month, 6.5%, 30 years",
      input: null,
      expect: (o) => row(o, "Mortgage") === "354,392.24" && o.primary.value === "414,392.24",
    },
    {
      name: "debts cap it by the 36% rule",
      input: null,
      opts: { debts: 1000 },
      expect: (o) => row(o, "Housing payment limit") === "1,880.00 a month",
    },
    {
      name: "edge: 0% interest",
      input: null,
      opts: { r: 0, down: 0 },
      expect: (o) => row(o, "Mortgage") === "806,400.00",
    },
    { name: "invalid: debts use it all", input: null, opts: { debts: 5000 }, error: "already use up" },
  ],
});
export default def;
