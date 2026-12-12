import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { revenue: number; spend: number; margin: number };

// ROAS = ad revenue ÷ ad spend. Break-even ROAS = 1 ÷ gross margin; profit = revenue × margin − spend. Cross-checks:
// 5,000 from 1,000 → 5.00x (500%); at a 40% margin break-even is 2.50x and profit 1,000; 2,000 from 1,000 at 40% →
// loss 200.
const def = calc<Opt>({
  id: "roas-calculator",
  name: "ROAS Calculator",
  category: "Business",
  keywords: [
    "roas calculator",
    "return on ad spend",
    "break even roas",
    "ad profitability",
    "facebook ads roas",
    "google ads roas",
  ],
  about:
    "Return on ad spend from revenue and spend, the break-even ROAS for your margin, and whether the ads made a profit.",
  options: {
    defaults: { revenue: 5000, spend: 1000, margin: 40 },
    fields: [
      { key: "revenue", label: "Revenue from ads", type: "number", min: 0, max: 1e13 },
      { key: "spend", label: "Ad spend", type: "number", min: 0, max: 1e13 },
      { key: "margin", label: "Gross margin", type: "number", min: 0, max: 100, unit: "%" },
    ],
  },
  async run(_, o) {
    const rev = amount(o.revenue, "Revenue");
    const spend = amount(o.spend, "Ad spend");
    if (spend.lte(0)) throw new ToolError("Ad spend must be more than 0.");
    const m = amount(o.margin, "Margin", 0, 100).div(100);
    const roas = rev.div(spend);
    const profit = rev.mul(m).minus(spend);
    return {
      primary: { label: "ROAS", value: `${roas.toFixed(2)}x` },
      rows: [
        ["As a percentage", pct(roas.mul(100), 0)],
        ["Break-even ROAS", m.gt(0) ? `${(1 / m.toNumber()).toFixed(2)}x` : "never (no margin)"],
        [profit.gte(0) ? "Profit after ads" : "Loss after ads", money(profit.abs())],
      ],
    };
  },
  examples: [
    {
      name: "5,000 from 1,000",
      input: null,
      expect: (o) =>
        o.primary.value === "5.00x" &&
        row(o, "As a percentage") === "500%" &&
        row(o, "Break-even ROAS") === "2.50x" &&
        row(o, "Profit after ads") === "1,000.00",
    },
    { name: "a loss", input: null, opts: { revenue: 2000 }, expect: (o) => row(o, "Loss after ads") === "200.00" },
    {
      name: "edge: no margin",
      input: null,
      opts: { margin: 0 },
      expect: (o) => row(o, "Break-even ROAS") === "never (no margin)",
    },
    { name: "invalid: no spend", input: null, opts: { spend: 0 }, error: "more than 0" },
  ],
});
export default def;
