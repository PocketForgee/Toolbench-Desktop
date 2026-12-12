import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { irr } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { flows: string; r: number };

// NPV = Σ cₜ / (1 + r)^t with the first flow at t = 0 (today); IRR is the r where NPV = 0. Cross-checks:
// Microsoft's NPV example (10%: −10,000, 3,000, 4,200, 6,800) → 1,307.29 here, = Excel's 1,188.44 × 1.1 because Excel
// discounts the first value a period too; Microsoft's IRR example (−70,000, 12,000, 15,000, 18,000, 21,000, 26,000)
// → 8.66%; payback counts the periods until the running total turns positive.
const def = calc<Opt>({
  id: "npv-and-irr-calculator",
  name: "NPV & IRR Calculator",
  category: "Finance",
  keywords: ["npv", "irr", "net present value", "internal rate of return", "discounted cash flow", "payback period"],
  about:
    "Net present value at a discount rate, internal rate of return and payback period for a series of yearly cash flows starting today.",
  options: {
    defaults: { flows: "-70000\n12000\n15000\n18000\n21000\n26000", r: 10 },
    fields: [
      { key: "flows", label: "Cash flows, one a period from today (outflows negative)", type: "text", multiline: true },
      { key: "r", label: "Discount rate", type: "number", min: 0, max: 100, step: 0.25, unit: "%" },
    ],
  },
  async run(_, o) {
    const flows = String(o.flows ?? "")
      .split(/[\n,;]+/)
      .map((x) => x.trim().replace(/[\s₹$£€]/g, ""))
      .filter(Boolean)
      .map((x) => {
        const v = Number(x);
        if (!Number.isFinite(v) || Math.abs(v) > 1e13) throw new ToolError(`"${x.slice(0, 20)}" isn't an amount.`);
        return v;
      });
    if (flows.length < 2) throw new ToolError("Enter at least two cash flows.");
    if (flows.length > 1000) throw new ToolError("Up to 1,000 cash flows.");
    const r = typeof o.r === "number" && o.r >= 0 && o.r <= 100 ? o.r / 100 : NaN;
    if (Number.isNaN(r)) throw new ToolError("Discount rate must be from 0 to 100%.");
    const npv = flows.reduce((s, c, t) => s + c / (1 + r) ** t, 0);
    const i = flows.some((c) => c < 0) && flows.some((c) => c > 0) ? irr(flows) : null;
    let run = 0;
    const payback = flows.findIndex((c) => (run += c) >= 0 && c !== 0);
    return {
      primary: { label: `NPV at ${pct(r * 100)}`, value: money(npv) },
      rows: [
        ["IRR", i === null ? "none" : pct(i * 100)],
        ["Payback", payback < 1 ? "not within these flows" : `period ${payback}`],
        ["Sum of flows", money(flows.reduce((s, c) => s + c, 0))],
      ],
    };
  },
  examples: [
    {
      name: "Microsoft's IRR example",
      input: null,
      expect: (o) => row(o, "IRR") === "8.66%" && row(o, "Payback") === "period 5",
    },
    {
      name: "Microsoft's NPV example, flow 0 today",
      input: null,
      opts: { flows: "-10000, 3000, 4200, 6800" },
      expect: (o) => o.primary.value === "1,307.29",
    },
    {
      name: "edge: never pays back",
      input: null,
      opts: { flows: "-100\n10\n10" },
      expect: (o) => row(o, "Payback") === "not within these flows",
    },
    { name: "invalid: one flow", input: null, opts: { flows: "-100" }, error: "at least two" },
  ],
});
export default def;
