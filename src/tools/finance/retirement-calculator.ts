import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, D0, d, fvSeries, rate, sum } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = {
  age: number;
  retire: number;
  life: number;
  spend: number;
  inf: number;
  pre: number;
  post: number;
  have: number;
};

// Spending grows with inflation to retirement. The corpus must pay that year's spending at the start of each year,
// rising with inflation, while the rest earns the post-retirement return: corpus = Σ Y·((1+inf)/(1+post))^k, k = 0…n−1.
// The monthly saving needed is the SIP (start of month, pre-retirement return) that grows to the corpus less what
// today's savings grow to. Cross-checks: 50,000 a month, all rates 0, 20 years of retirement → 1,20,00,000;
// with today's savings already enough → nothing to save; post return = inflation → corpus = Y × years.
const def = calc<Opt>({
  id: "retirement-calculator",
  name: "Retirement Calculator",
  category: "Finance",
  keywords: [
    "retirement planning",
    "retirement corpus",
    "how much to retire",
    "pension planning",
    "retirement savings",
    "monthly saving needed",
  ],
  about:
    "The corpus you need to retire on today's spending (grown with inflation) and the monthly saving that gets you there.",
  options: {
    defaults: { age: 30, retire: 60, life: 85, spend: 50000, inf: 6, pre: 12, post: 7, have: 0 },
    fields: [
      { key: "age", label: "Age now", type: "number", min: 15, max: 90, step: 1 },
      { key: "retire", label: "Retire at", type: "number", min: 16, max: 95, step: 1 },
      { key: "life", label: "Plan until age", type: "number", min: 17, max: 110, step: 1 },
      { key: "spend", label: "Spending today", type: "number", min: 0, unit: "a month" },
      { key: "inf", label: "Inflation", type: "number", min: 0, max: 20, step: 0.5, unit: "%" },
      { key: "pre", label: "Return before retiring", type: "number", min: 0, max: 30, step: 0.5, unit: "%" },
      { key: "post", label: "Return after retiring", type: "number", min: 0, max: 30, step: 0.5, unit: "%" },
      { key: "have", label: "Saved so far", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const age = count(o.age, "Age", 15, 90);
    const ret = count(o.retire, "Retirement age", 16, 95);
    const life = count(o.life, "Plan until age", 17, 110);
    if (ret <= age) throw new ToolError("Retirement must come after your age now.");
    if (life <= ret) throw new ToolError("Plan until an age after retirement.");
    const inf = rate(o.inf, "Inflation", 0, 20).div(100);
    const pre = rate(o.pre, "Return before", 0, 30).div(100);
    const post = rate(o.post, "Return after", 0, 30).div(100);
    const Y = amount(o.spend, "Spending")
      .mul(12)
      .mul(inf.plus(1).pow(ret - age));
    const q = inf.plus(1).div(post.plus(1));
    const corpus = sum(Array.from({ length: life - ret }, (_, k) => Y.mul(q.pow(k))));
    const n = (ret - age) * 12;
    const grown = amount(o.have, "Saved so far").mul(pre.plus(1).pow(ret - age));
    const gap = D0(corpus.minus(grown));
    const i = pre.div(12);
    const sip = gap.isZero() ? d(0) : gap.div(fvSeries(d(1), i, n, true));
    return {
      primary: { label: "to save a month", value: money(sip) },
      rows: [
        ["Corpus needed at retirement", money(corpus)],
        ["Spending in your first year retired", money(Y)],
        ["Today's savings grow to", money(grown)],
        ["Years of retirement", String(life - ret)],
      ],
    };
  },
  examples: [
    {
      name: "all rates 0",
      input: null,
      opts: { age: 40, retire: 60, life: 80, inf: 0, pre: 0, post: 0 },
      expect: (o) => row(o, "Corpus needed at retirement") === "12,000,000.00" && o.primary.value === "50,000.00",
    },
    { name: "already saved enough", input: null, opts: { have: 1e12 }, expect: (o) => o.primary.value === "0.00" },
    {
      name: "post return = inflation",
      input: null,
      opts: { inf: 7, age: 59 },
      expect: (o) => row(o, "Corpus needed at retirement") === "16,050,000.00",
    },
    { name: "invalid: retire before now", input: null, opts: { retire: 25 }, error: "after your age" },
  ],
});
export default def;
