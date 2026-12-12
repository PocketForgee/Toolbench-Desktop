import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, d, rate } from "../_lib/fin";
import { D, money } from "../_lib/money";

type Opt = {
  salary: number;
  age: number;
  retire: number;
  have: number;
  you: number;
  match: number;
  upTo: number;
  raise: number;
  r: number;
};

/** 2026 elective deferral limit with the age-based catch-up (IRS IR-2025-111; SECURE 2.0 super catch-up at 60–63). */
export function limit401k(age: number) {
  if (age >= 60 && age <= 63) return 24500 + 11250;
  return age >= 50 ? 24500 + 8000 : 24500;
}

// Yearly: your contribution (capped at the year's limit, which this tool keeps at 2026 values), the employer match
// (match % of your contribution, on up to `upTo`% of salary), growth at the return, contributions at year end.
// Cross-checks: $10,000 a year (no match, no raise) for 30 years at 7% → $944,607.86 (FV of an annuity); the limit
// caps a 30% contribution on $100,000 to $24,500; 50% match up to 6% on $100,000 adds $3,000 a year.
const def = calc<Opt>({
  id: "401-k-calculator",
  name: "401(k) Calculator",
  category: "Finance",
  keywords: [
    "401k",
    "401(k) calculator",
    "employer match",
    "retirement savings",
    "catch-up contributions",
    "401k growth",
  ],
  about:
    "What your 401(k) grows to by retirement with your contributions, the employer match, pay raises and the 2026 contribution limits.",
  region: "US",
  options: {
    defaults: { salary: 100000, age: 35, retire: 65, have: 0, you: 10, match: 50, upTo: 6, raise: 0, r: 7 },
    fields: [
      { key: "salary", label: "Salary", type: "number", min: 0, unit: "a year" },
      { key: "age", label: "Age now", type: "number", min: 16, max: 80, step: 1 },
      { key: "retire", label: "Retire at", type: "number", min: 17, max: 85, step: 1 },
      { key: "have", label: "Balance now", type: "number", min: 0 },
      { key: "you", label: "You put in", type: "number", min: 0, max: 100, unit: "% of salary" },
      { key: "match", label: "Employer matches", type: "number", min: 0, max: 200, unit: "% of yours" },
      { key: "upTo", label: "on up to", type: "number", min: 0, max: 100, unit: "% of salary" },
      { key: "raise", label: "Pay rises", type: "number", min: 0, max: 20, step: 0.5, unit: "% a year" },
      { key: "r", label: "Return", type: "number", min: 0, max: 20, step: 0.5, unit: "% a year" },
    ],
  },
  async run(_, o) {
    let salary = amount(o.salary, "Salary");
    const age = count(o.age, "Age", 16, 80);
    const years = count(o.retire, "Retirement age", 17, 85) - age;
    if (years < 1) throw new ToolError("Retirement must be at least a year away.");
    const you = rate(o.you, "Your contribution", 0, 100).div(100);
    const match = rate(o.match, "Match", 0, 200).div(100);
    const upTo = rate(o.upTo, "Match limit", 0, 100).div(100);
    const g = rate(o.raise, "Pay rise", 0, 20).div(100);
    const r = rate(o.r, "Return", 0, 20).div(100);
    let bal = amount(o.have, "Balance now");
    let mine = d(0);
    let theirs = d(0);
    let firstYou = d(0);
    for (let y = 0; y < years; y++) {
      if (y) salary = salary.mul(g.plus(1));
      const c = D.min(salary.mul(you), d(limit401k(age + y)));
      const m = D.min(c, salary.mul(upTo)).mul(match);
      if (!y) firstYou = c;
      bal = bal.mul(r.plus(1)).plus(c).plus(m);
      mine = mine.plus(c);
      theirs = theirs.plus(m);
    }
    return {
      primary: { label: `at ${o.retire}`, value: money(bal) },
      rows: [
        ["You put in", money(mine)],
        ["Employer put in", money(theirs)],
        ["Growth", money(bal.minus(mine).minus(theirs).minus(amount(o.have, "Balance now")))],
        ["Your contribution this year", money(firstYou)],
        ["2026 limit at your age", money(limit401k(age))],
      ],
    };
  },
  examples: [
    {
      name: "$10,000 a year for 30 years at 7%",
      input: null,
      opts: { match: 0 },
      expect: (o) => o.primary.value === "944,607.86",
    },
    {
      name: "the yearly limit caps it",
      input: null,
      opts: { you: 30 },
      expect: (o) => row(o, "Your contribution this year") === "24,500.00",
    },
    {
      name: "50% match up to 6%",
      input: null,
      opts: { retire: 36 },
      expect: (o) => row(o, "Employer put in") === "3,000.00",
    },
    {
      name: "edge: catch-up at 61",
      input: null,
      opts: { age: 61, retire: 62, you: 50 },
      expect: (o) => row(o, "Your contribution this year") === "35,750.00",
    },
    { name: "invalid: retire now", input: null, opts: { retire: 35 }, error: "at least a year" },
  ],
});
export default def;
