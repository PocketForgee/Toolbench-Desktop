import { calc, row } from "../_lib/calc";
import { amount, count, D0 } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { spend: number; months: number; have: number; save: number };

// Target = essential monthly spending × months of cover (3–6 is the usual advice; 6–12 for one income or irregular
// pay). Cross-checks: 40,000 × 6 = 2,40,000; with 1,00,000 saved and 10,000 a month → 14 months to go; already
// covered → 0.
const def = calc<Opt>({
  id: "emergency-fund-calculator",
  name: "Emergency Fund Calculator",
  category: "Finance",
  keywords: ["emergency fund", "rainy day fund", "months of expenses", "safety net", "savings buffer", "job loss fund"],
  about:
    "How big your emergency fund should be for the months of cover you want, what is left to save and how long that takes.",
  options: {
    defaults: { spend: 40000, months: 6, have: 100000, save: 10000 },
    fields: [
      { key: "spend", label: "Essential spending", type: "number", min: 0, unit: "a month" },
      {
        key: "months",
        label: "Months of cover",
        type: "segmented",
        choices: [
          [3, "3"],
          [6, "6"],
          [9, "9"],
          [12, "12"],
        ],
      },
      { key: "have", label: "Saved so far", type: "number", min: 0 },
      { key: "save", label: "You can put aside", type: "number", min: 0, unit: "a month" },
    ],
  },
  async run(_, o) {
    const target = amount(o.spend, "Spending").mul(count(Number(o.months), "Months", 1, 24));
    const left = D0(target.minus(amount(o.have, "Saved so far")));
    const save = amount(o.save, "Monthly saving");
    return {
      primary: { label: "emergency fund", value: money(target) },
      rows: [
        ["Still to save", money(left)],
        ["Months to get there", left.isZero() ? "0" : save.isZero() ? "–" : left.div(save).ceil().toString()],
      ],
    };
  },
  examples: [
    {
      name: "6 months of 40,000",
      input: null,
      expect: (o) => o.primary.value === "240,000.00" && row(o, "Months to get there") === "14",
    },
    {
      name: "already covered",
      input: null,
      opts: { have: 500000 },
      expect: (o) => row(o, "Still to save") === "0.00" && row(o, "Months to get there") === "0",
    },
    {
      name: "edge: nothing set aside",
      input: null,
      opts: { save: 0 },
      expect: (o) => row(o, "Months to get there") === "–",
    },
    { name: "invalid: negative spending", input: null, opts: { spend: -1 }, error: "Spending" },
  ],
});
export default def;
