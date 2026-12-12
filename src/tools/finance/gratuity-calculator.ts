import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, count, d } from "../_lib/fin";
import { D, money } from "../_lib/money";

type Opt = { pay: number; y: number; m: number; covered: boolean };

// Payment of Gratuity Act 1972 s.4: 15 days' wages for each completed year (a part year over 6 months counts as a
// year), a month taken as 26 working days: pay × 15/26 × years; ceiling 20,00,000 (2018 amendment). Not covered by
// the Act: half a month's pay a completed year (15/30), s.10(10)(iii). Payable after 5 years' service.
// Cross-checks: 50,000 for 10 years → 2,88,461.54; 10 years 7 months counts 11 → 3,17,307.69; not covered, 10 years
// → 2,50,000.00.
const def = calc<Opt>({
  id: "gratuity-calculator",
  name: "Gratuity Calculator",
  category: "Finance",
  keywords: ["gratuity", "gratuity calculator", "15/26", "payment of gratuity act", "gratuity formula", "leaving job"],
  about:
    "Gratuity due on leaving: last basic + DA × 15/26 × years of service (over 6 months rounds up), capped at 20 lakh, after 5 years.",
  region: "IN",
  options: {
    defaults: { pay: 50000, y: 10, m: 0, covered: true },
    fields: [
      { key: "pay", label: "Last basic + DA", type: "number", min: 0, unit: "a month" },
      { key: "y", label: "Years of service", type: "number", min: 0, max: 60, step: 1 },
      { key: "m", label: "and months", type: "number", min: 0, max: 11, step: 1 },
      { key: "covered", label: "Employer covered by the Gratuity Act", type: "toggle" },
    ],
  },
  async run(_, o) {
    const pay = amount(o.pay, "Pay");
    const y = count(o.y, "Years", 0, 60);
    const m = count(o.m, "Months", 0, 11);
    if (y < 5 && !(y === 4 && m > 6 && o.covered === true))
      throw new ToolError("Gratuity is due after 5 years of service.");
    const years = o.covered === true ? y + (m > 6 ? 1 : 0) : y;
    const raw = o.covered === true ? pay.mul(15).mul(years).div(26) : pay.mul(15).mul(years).div(30);
    const cap = d(2000000);
    return {
      primary: { label: "gratuity", value: money(D.min(raw, cap)) },
      rows: [
        ["Years counted", String(years)],
        ["Formula", o.covered === true ? "pay × 15/26 × years" : "pay × 15/30 × years"],
        ...(raw.gt(cap) ? [["Before the 20 lakh ceiling", money(raw)] as [string, string]] : []),
      ],
    };
  },
  examples: [
    { name: "50,000 for 10 years", input: null, expect: (o) => o.primary.value === "288,461.54" },
    {
      name: "10 years 7 months counts 11",
      input: null,
      opts: { m: 7 },
      expect: (o) => o.primary.value === "317,307.69" && row(o, "Years counted") === "11",
    },
    {
      name: "not covered by the Act",
      input: null,
      opts: { covered: false, m: 7 },
      expect: (o) => o.primary.value === "250,000.00",
    },
    {
      name: "edge: the 20 lakh ceiling",
      input: null,
      opts: { pay: 500000, y: 30 },
      expect: (o) => o.primary.value === "2,000,000.00",
    },
    { name: "invalid: 3 years", input: null, opts: { y: 3 }, error: "after 5 years" },
  ],
});
export default def;
