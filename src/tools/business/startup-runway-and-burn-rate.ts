import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";
import { monthIndex, monthName } from "../_lib/month";

type Opt = { cash: number; revenue: number; expenses: number; revGrowth: number; expGrowth: number; start: string };

// Net burn = expenses − revenue; runway = cash ÷ net burn, month by month when revenue or costs grow. Cross-checks:
// 1,200,000 in the bank, 50,000 in, 150,000 out → burn 100,000, 12.0 months, cash out in Jan 2028 from Jan 2027;
// revenue 150,000 → break-even; 10% monthly revenue growth → break-even in month 13 with cash left.
const def = calc<Opt>({
  id: "startup-runway-and-burn-rate",
  name: "Startup Runway & Burn Rate",
  category: "Business",
  keywords: ["runway calculator", "burn rate", "cash runway", "startup runway", "months of cash", "default alive"],
  about:
    "Gross and net burn, months of runway and the month cash runs out, with monthly growth in revenue and costs, and whether you reach break-even first.",
  options: {
    defaults: { cash: 1200000, revenue: 50000, expenses: 150000, revGrowth: 0, expGrowth: 0, start: "2027-01" },
    fields: [
      { key: "cash", label: "Cash in the bank", type: "number", min: 0, max: 1e13 },
      { key: "revenue", label: "Monthly revenue", type: "number", min: 0, max: 1e12 },
      { key: "expenses", label: "Monthly expenses", type: "number", min: 0, max: 1e12 },
      { key: "revGrowth", label: "Revenue growth a month", type: "number", min: -50, max: 100, step: 0.1, unit: "%" },
      { key: "expGrowth", label: "Expense growth a month", type: "number", min: -50, max: 100, step: 0.1, unit: "%" },
      { key: "start", label: "First month", type: "text", placeholder: "2027-01" },
    ],
  },
  async run(_, o) {
    let bal = num(o.cash, "Cash", 0, 1e13);
    let rev = num(o.revenue, "Revenue", 0, 1e12);
    let exp = num(o.expenses, "Expenses", 0, 1e12);
    const rg = 1 + num(o.revGrowth, "Revenue growth", -50, 100) / 100;
    const eg = 1 + num(o.expGrowth, "Expense growth", -50, 100) / 100;
    const start = monthIndex(o.start, "First month");
    const burn0 = exp - rev;
    let runway: number | null = null;
    let breakEven: number | null = null;
    for (let m = 1; m <= 600; m++) {
      const net = exp - rev;
      if (net <= 0 && breakEven === null) breakEven = m;
      if (net > 0 && bal - net < 0) {
        runway = m - 1 + bal / net;
        break;
      }
      bal -= net;
      rev *= rg;
      exp *= eg;
    }
    const out = runway === null ? null : start + Math.floor(runway);
    return {
      primary:
        runway === null
          ? { label: "runway", value: "Cash lasts" }
          : { label: "months of runway", value: runway.toFixed(1) },
      rows: [
        ["Gross burn", `${money(o.expenses)} a month`],
        [burn0 >= 0 ? "Net burn" : "Net gain", `${money(Math.abs(burn0))} a month`],
        ["Cash runs out", out === null ? "not within 50 years" : monthName(out)],
        [
          "Break-even",
          breakEven === null
            ? "not before the cash runs out"
            : breakEven === 1
              ? "already"
              : `month ${breakEven} (${monthName(start + breakEven - 1)})`,
        ],
      ],
      note: "Runway counts whole months of spending; raise or cut 6 to 9 months before the cash runs out.",
    };
  },
  examples: [
    {
      name: "1.2M, burning 100k a month",
      input: null,
      expect: (o) =>
        o.primary.value === "12.0" &&
        row(o, "Cash runs out") === "Jan 2028" &&
        row(o, "Net burn") === "100,000.00 a month",
    },
    {
      name: "break-even now",
      input: null,
      opts: { revenue: 150000 },
      expect: (o) => o.primary.value === "Cash lasts" && row(o, "Break-even") === "already",
    },
    {
      name: "edge: 10% revenue growth",
      input: null,
      opts: { revGrowth: 10 },
      expect: (o) => o.primary.value === "Cash lasts" && row(o, "Break-even") === "month 13 (Jan 2028)",
    },
    { name: "invalid: bad start month", input: null, opts: { start: "Jan" }, error: "YYYY-MM" },
  ],
});
export default def;
