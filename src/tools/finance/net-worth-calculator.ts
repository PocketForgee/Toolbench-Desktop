import { calc, row } from "../_lib/calc";
import { sum } from "../_lib/fin";
import { money, pct } from "../_lib/money";
import { parseLines } from "./salary-slip-generator";

type Opt = { assets: string; debts: string };

// Net worth = Σ assets − Σ liabilities. Cross-checks: 15,00,000 of assets and 4,00,000 of debt → 11,00,000 and a
// debt ratio of 26.67%; no debts → net worth equals assets; more debt than assets → negative.
const def = calc<Opt>({
  id: "net-worth-calculator",
  name: "Net Worth Calculator",
  category: "Finance",
  keywords: ["net worth", "assets and liabilities", "personal balance sheet", "how rich am i", "wealth", "debt ratio"],
  about:
    "Your net worth from a list of what you own and what you owe, with totals and the share of assets that is debt.",
  options: {
    defaults: { assets: "Savings, 300000\nMutual funds, 700000\nCar, 500000", debts: "Car loan, 400000" },
    fields: [
      { key: "assets", label: "Assets: name, value", type: "text", multiline: true },
      { key: "debts", label: "Liabilities: name, amount owed", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const a = sum(parseLines(o.assets, "Assets").map((x) => x.v));
    const l = sum(parseLines(o.debts, "Liabilities").map((x) => x.v));
    return {
      primary: { label: "net worth", value: money(a.minus(l)) },
      rows: [
        ["Assets", money(a)],
        ["Liabilities", money(l)],
        ["Debt to assets", a.isZero() ? "–" : pct(l.div(a).mul(100))],
      ],
    };
  },
  examples: [
    {
      name: "15 lakh assets, 4 lakh debt",
      input: null,
      expect: (o) => o.primary.value === "1,100,000.00" && row(o, "Debt to assets") === "26.67%",
    },
    { name: "no debts", input: null, opts: { debts: "" }, expect: (o) => o.primary.value === "1,500,000.00" },
    {
      name: "edge: more debt than assets",
      input: null,
      opts: { assets: "Cash, 1000", debts: "Card, 3000" },
      expect: (o) => o.primary.value === "−2,000.00",
    },
    { name: "invalid: a line without an amount", input: null, opts: { assets: "House" }, error: "name, amount" },
  ],
});
export default def;
