import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d } from "../_lib/fin";
import { D, money } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { debts: string; budget: number; how: string };
type Debt = { name: string; bal: Dec; apr: Dec; min: Dec; done: number };

export function parseDebts(text: string): Debt[] {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new ToolError("Enter one debt a line: name, balance, APR %, minimum payment.");
  if (lines.length > 50) throw new ToolError("Enter up to 50 debts.");
  return lines.map((l) => {
    const p = l.split(",").map((x) => x.trim().replace(/[%$₹£€]/g, ""));
    const [bal, apr, min] = p.slice(-3).map(Number);
    if (
      p.length < 4 ||
      ![bal, apr, min].every((x) => Number.isFinite(x)) ||
      bal! < 0 ||
      apr! < 0 ||
      apr! > 100 ||
      min! <= 0
    )
      throw new ToolError(`"${l.slice(0, 40)}": write name, balance, APR %, minimum payment.`);
    return { name: p.slice(0, -3).join(", ") || "Debt", bal: d(bal!), apr: d(apr!), min: d(min!), done: 0 };
  });
}

/** Month by month: interest (to the cent) on each, minimums on all, everything left to the target debt. */
export function plan(debts: Debt[], budget: Dec, how: "snowball" | "avalanche") {
  const ds = debts.map((x) => ({ ...x }));
  const mins = ds.reduce((s, x) => s.plus(x.min), d(0));
  if (budget.lt(mins)) throw new ToolError(`The budget must cover the minimums: ${money(mins)} a month.`);
  let interest = d(0);
  for (let m = 1; m <= 1200; m++) {
    for (const x of ds)
      if (x.bal.gt(0)) {
        const i = x.bal.mul(x.apr).div(1200).toDecimalPlaces(2, D.ROUND_HALF_UP);
        x.bal = x.bal.plus(i);
        interest = interest.plus(i);
      }
    let left = budget;
    for (const x of ds)
      if (x.bal.gt(0)) {
        const p = D.min(x.min, x.bal);
        x.bal = x.bal.minus(p);
        left = left.minus(p);
      }
    const order = ds
      .filter((x) => x.bal.gt(0))
      .sort((a, b) => (how === "snowball" ? a.bal.cmp(b.bal) : b.apr.cmp(a.apr) || a.bal.cmp(b.bal)));
    for (const x of order) {
      const p = D.min(left, x.bal);
      x.bal = x.bal.minus(p);
      left = left.minus(p);
    }
    for (const x of ds) if (x.bal.isZero() && !x.done) x.done = m;
    if (ds.every((x) => x.bal.isZero())) return { months: m, interest, ds };
  }
  throw new ToolError("At this budget the debts aren't cleared within 100 years.");
}

// Snowball (smallest balance first, Dave Ramsey) and avalanche (highest APR first). Cross-checks: one debt matches the
// credit card payoff ($5,000 at 18%, $200 → 32 months); avalanche never pays more interest than snowball; a budget equal
// to the minimums pays each debt on its own schedule.
const def = calc<Opt>({
  id: "debt-payoff-planner-snowball-avalanche",
  name: "Debt Payoff Planner (Snowball/Avalanche)",
  category: "Finance",
  keywords: ["debt snowball", "debt avalanche", "pay off debt", "debt free date", "multiple debts", "debt plan"],
  about:
    "A month-by-month plan for several debts: minimums on all, the rest to the smallest balance (snowball) or the highest rate (avalanche), with the debt-free date and the interest each way.",
  options: {
    defaults: {
      debts: "Card A, 3000, 22, 90\nCard B, 1200, 18, 40\nCar loan, 9000, 7, 250",
      budget: 600,
      how: "avalanche",
    },
    fields: [
      { key: "debts", label: "Debts: name, balance, APR %, minimum", type: "text", multiline: true },
      { key: "budget", label: "Total to pay each month", type: "number", min: 0 },
      {
        key: "how",
        label: "Method",
        type: "segmented",
        choices: [
          ["avalanche", "Avalanche (highest rate)"],
          ["snowball", "Snowball (smallest balance)"],
        ],
      },
    ],
  },
  async run(_, o) {
    if (o.how !== "snowball" && o.how !== "avalanche") throw new ToolError("Pick snowball or avalanche.");
    const debts = parseDebts(String(o.debts ?? ""));
    const budget = amount(o.budget, "Monthly budget");
    const r = plan(debts, budget, o.how);
    const other = plan(debts, budget, o.how === "snowball" ? "avalanche" : "snowball");
    return {
      primary: { label: "months to debt-free", value: String(r.months) },
      rows: [
        ["Total interest", money(r.interest)],
        [
          `With ${o.how === "snowball" ? "avalanche" : "snowball"} instead`,
          `${other.months} months, ${money(other.interest)} interest`,
        ],
      ],
      table: {
        caption: "Paid off in order",
        head: ["Debt", "Paid off in month", "APR"],
        rows: [...r.ds].sort((a, b) => a.done - b.done).map((x) => [x.name, String(x.done), `${x.apr}%`]),
      },
    };
  },
  examples: [
    {
      name: "one debt matches the card payoff",
      input: null,
      opts: { debts: "Card, 5000, 18, 25", budget: 200 },
      expect: (o) => o.primary.value === "32",
    },
    {
      name: "avalanche pays card A first",
      input: null,
      expect: (o) =>
        o.table!.rows[0]![0] === "Card A" &&
        Number(row(o, "Total interest")!.replace(/,/g, "")) <=
          Number(
            row(o, "With snowball instead")!
              .split(", ")[1]!
              .replace(/[^\d.]/g, ""),
          ),
    },
    {
      name: "edge: snowball pays the smallest first",
      input: null,
      opts: { how: "snowball" },
      expect: (o) => o.table!.rows[0]![0] === "Card B",
    },
    { name: "invalid: budget below minimums", input: null, opts: { budget: 100 }, error: "cover the minimums" },
  ],
});
export default def;
