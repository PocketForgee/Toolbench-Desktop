import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, D0, d } from "../_lib/fin";
import { D, money, pct } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Status = "single" | "mfj" | "mfs";
type Opt = {
  status: string;
  wages: number;
  other: number;
  pre: number;
  itemized: number;
  kids: number;
  withheld: number;
};

// Tax year 2026, IRS Rev. Proc. 2025-32 (as amended by the One Big Beautiful Bill Act). Edit TABLE each year.
const INF = Number.POSITIVE_INFINITY;
const TABLE: Record<Status, { std: number; brackets: [number, number][]; ctcPhase: number; addlMedicare: number }> = {
  single: {
    std: 16100,
    brackets: [
      [12400, 10],
      [50400, 12],
      [105700, 22],
      [201775, 24],
      [256225, 32],
      [640600, 35],
      [INF, 37],
    ],
    ctcPhase: 200000,
    addlMedicare: 200000,
  },
  mfj: {
    std: 32200,
    brackets: [
      [24800, 10],
      [100800, 12],
      [211400, 22],
      [403550, 24],
      [512450, 32],
      [768700, 35],
      [INF, 37],
    ],
    ctcPhase: 400000,
    addlMedicare: 250000,
  },
  mfs: {
    std: 16100,
    brackets: [
      [12400, 10],
      [50400, 12],
      [105700, 22],
      [201775, 24],
      [256225, 32],
      [384350, 35],
      [INF, 37],
    ],
    ctcPhase: 200000,
    addlMedicare: 125000,
  },
};
const SS_BASE = 184500; // 2026 Social Security wage base (SSA)
const CTC = 2200; // per qualifying child under 17

function bracketTax(x: Dec, b: [number, number][]) {
  let tax = d(0);
  let low = 0;
  let top = 0;
  for (const [up, r] of b) {
    if (x.lte(low)) break;
    tax = tax.plus(
      D.min(x, d(up === INF ? x.toNumber() : up))
        .minus(low)
        .mul(r)
        .div(100),
    );
    top = r;
    low = up;
  }
  return { tax, top };
}

// Cross-checks (2026 tables): single, $100,000 wages → taxable 83,900 → tax $13,170.00; married jointly $150,000 →
// taxable 117,800 → $15,340.00; single $250,000: Social Security stops at $184,500 (11,439.00), additional Medicare
// 0.9% over $200,000 (450.00); child tax credit $2,200 a child, less $50 per $1,000 over $200,000 / $400,000.
const def = calc<Opt>({
  id: "us-federal-income-tax-estimator",
  name: "US Federal Income Tax Estimator",
  category: "Finance",
  keywords: ["us income tax", "federal tax", "tax brackets 2026", "irs", "refund estimate", "fica"],
  about:
    "Federal income tax for 2026 from wages and other income: standard or itemized deduction, brackets, child tax credit, FICA, and the refund or amount owed against what was withheld.",
  region: "US",
  options: {
    defaults: { status: "single", wages: 100000, other: 0, pre: 0, itemized: 0, kids: 0, withheld: 0 },
    fields: [
      {
        key: "status",
        label: "Filing status",
        type: "segmented",
        choices: [
          ["single", "Single"],
          ["mfj", "Married jointly"],
          ["mfs", "Married separately"],
        ],
      },
      { key: "wages", label: "Wages (W-2 box 1 before pre-tax)", type: "number", min: 0 },
      { key: "other", label: "Other taxable income", type: "number", min: 0 },
      { key: "pre", label: "Pre-tax 401(k), HSA, etc.", type: "number", min: 0 },
      { key: "itemized", label: "Itemized deductions (0 = standard)", type: "number", min: 0 },
      { key: "kids", label: "Children under 17", type: "number", min: 0, max: 20, step: 1 },
      { key: "withheld", label: "Federal tax withheld", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(TABLE, o.status)) throw new ToolError("Pick a filing status.");
    const t = TABLE[o.status as Status];
    const wages = amount(o.wages, "Wages");
    const pre = amount(o.pre, "Pre-tax contributions");
    if (pre.gt(wages)) throw new ToolError("Pre-tax contributions can't be more than wages.");
    const agi = wages.minus(pre).plus(amount(o.other, "Other income"));
    const item = amount(o.itemized, "Itemized deductions");
    const deduction = item.gt(t.std) ? item : d(t.std);
    const taxable = D0(agi.minus(deduction));
    const { tax, top } = bracketTax(taxable, t.brackets);
    const over = D0(agi.minus(t.ctcPhase));
    const credit = D0(d(count(o.kids, "Children", 0, 20) * CTC).minus(over.div(1000).ceil().mul(50)));
    const income = D0(tax.minus(credit));
    const ss = D.min(wages, d(SS_BASE)).mul(6.2).div(100);
    const medicare = wages
      .mul(1.45)
      .div(100)
      .plus(D0(wages.minus(t.addlMedicare)).mul(0.9).div(100));
    const owe = income.minus(amount(o.withheld, "Tax withheld"));
    return {
      primary: { label: "federal income tax", value: money(income) },
      rows: [
        ["Taxable income", money(taxable)],
        [item.gt(t.std) ? "Itemized deduction" : "Standard deduction", money(deduction)],
        ["Child tax credit used", money(D.min(credit, tax))],
        ["Top bracket", `${top}%`],
        ["Effective rate", agi.isZero() ? "0.00%" : pct(income.div(agi).mul(100))],
        ["Social Security", money(ss)],
        ["Medicare", money(medicare)],
        [owe.gte(0) ? "You owe" : "Refund", money(owe.abs())],
      ],
    };
  },
  examples: [
    {
      name: "single, $100,000 wages",
      input: null,
      expect: (o) => row(o, "Taxable income") === "83,900.00" && o.primary.value === "13,170.00",
    },
    {
      name: "married jointly, $150,000",
      input: null,
      opts: { status: "mfj", wages: 150000 },
      expect: (o) => o.primary.value === "15,340.00",
    },
    {
      name: "single $250,000: FICA caps",
      input: null,
      opts: { wages: 250000 },
      expect: (o) => row(o, "Social Security") === "11,439.00" && row(o, "Medicare") === "4,075.00",
    },
    {
      name: "edge: two kids wipe out a small tax",
      input: null,
      opts: { wages: 30000, kids: 2 },
      expect: (o) => o.primary.value === "0.00",
    },
    { name: "invalid: pre-tax over wages", input: null, opts: { pre: 200000 }, error: "more than wages" },
  ],
});
export default def;
