import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { d, sum } from "../_lib/fin";
import { money, pct } from "../_lib/money";

type Opt = { buys: string; price: number };

// Average cost = Σ(qty × price) / Σ qty (weighted average, as brokers show it). Cross-checks: 100 at 200 + 50 at 170
// → 190.00; selling at 209 is +10.00%; one buy averages to itself.
const def = calc<Opt>({
  id: "stock-average-calculator",
  name: "Stock Average Calculator",
  category: "Finance",
  keywords: ["stock average", "average down", "average buy price", "share average", "cost basis", "averaging"],
  about: "Your average buy price over several purchases of a share, with the profit or loss at today's price.",
  options: {
    defaults: { buys: "100 @ 200\n50 @ 170", price: 209 },
    fields: [
      { key: "buys", label: "One buy a line: quantity @ price", type: "text", multiline: true },
      { key: "price", label: "Price now", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const lines = String(o.buys ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Enter one buy a line, like 100 @ 200.");
    if (lines.length > 500) throw new ToolError("Enter up to 500 buys.");
    const buys = lines.map((l) => {
      const m = /^([\d.,]+)\s*(?:@|at|x|×|,)\s*[₹$£€]?\s*([\d.,]+)$/i.exec(l);
      const q = m ? Number(m[1]!.replace(/,/g, "")) : NaN;
      const p = m ? Number(m[2]!.replace(/,/g, "")) : NaN;
      if (!(q > 0) || !(p >= 0) || q > 1e12 || p > 1e12)
        throw new ToolError(`"${l.slice(0, 40)}": write quantity @ price.`);
      return { q: d(q), cost: d(q).mul(p) };
    });
    const qty = sum(buys.map((b) => b.q));
    const cost = sum(buys.map((b) => b.cost));
    const avg = cost.div(qty);
    const now =
      typeof o.price === "number" && Number.isFinite(o.price) && o.price >= 0 && o.price <= 1e12 ? d(o.price) : null;
    if (!now) throw new ToolError("Price now must be a number, 0 or more.");
    const value = now.mul(qty);
    return {
      primary: { label: "average price", value: money(avg) },
      rows: [
        ["Shares", qty.toString()],
        ["Invested", money(cost)],
        ["Worth now", money(value)],
        ["Profit or loss", `${money(value.minus(cost))} (${avg.isZero() ? "–" : pct(now.div(avg).minus(1).mul(100))})`],
      ],
    };
  },
  examples: [
    {
      name: "100 at 200 and 50 at 170",
      input: null,
      expect: (o) => o.primary.value === "190.00" && row(o, "Profit or loss") === "2,850.00 (10.00%)",
    },
    {
      name: "one buy averages to itself",
      input: null,
      opts: { buys: "10 @ 1,234.5" },
      expect: (o) => o.primary.value === "1,234.50",
    },
    {
      name: "edge: a loss",
      input: null,
      opts: { price: 95 },
      expect: (o) => row(o, "Profit or loss")!.startsWith("−14,250.00"),
    },
    { name: "invalid: no price", input: null, opts: { buys: "100 shares" }, error: "quantity @ price" },
  ],
});
export default def;
