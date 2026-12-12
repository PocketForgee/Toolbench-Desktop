import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { d } from "../_lib/fin";
import { money, pct } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { items: string };

const UNITS: Record<string, [kind: "mass" | "volume" | "count", perBase: number, base: string]> = {
  g: ["mass", 0.001, "kg"],
  kg: ["mass", 1, "kg"],
  mg: ["mass", 1e-6, "kg"],
  oz: ["mass", 0.028349523125, "kg"],
  lb: ["mass", 0.45359237, "kg"],
  ml: ["volume", 0.001, "L"],
  l: ["volume", 1, "L"],
  cl: ["volume", 0.01, "L"],
  "fl oz": ["volume", 0.0295735295625, "L"],
  gal: ["volume", 3.785411784, "L"],
  pc: ["count", 1, "piece"],
  pcs: ["count", 1, "piece"],
  each: ["count", 1, "piece"],
  x: ["count", 1, "piece"],
};

// Price per kg, litre or piece for each pack; the cheapest wins. Cross-checks: 500 g for 120 vs 1 kg for 220 →
// 240.00 vs 220.00 a kg, the 500 g pack 9.09% dearer; 16 oz = 0.45359237 kg (NIST); g against ml is refused.
const def = calc<Opt>({
  id: "unit-price-comparison",
  name: "Unit Price Comparison",
  category: "Finance",
  keywords: ["unit price", "price per kg", "which is cheaper", "compare pack sizes", "price per litre", "best value"],
  about:
    "Which pack is the better buy: price per kg, litre or piece for each, the cheapest first, and how much more the others cost.",
  options: {
    defaults: { items: "Small, 120, 500 g\nLarge, 220, 1 kg" },
    fields: [{ key: "items", label: "One a line: name, price, size", type: "text", multiline: true }],
  },
  async run(_, o) {
    const lines = String(o.items ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) throw new ToolError("Enter at least two packs to compare.");
    if (lines.length > 50) throw new ToolError("Compare up to 50 packs.");
    let kind = "";
    const packs = lines.map((l) => {
      const m = /^(.*?),\s*[₹$£€]?\s*([\d.,]+)\s*,\s*([\d.]+)\s*(fl oz|[a-z]+)$/i.exec(l);
      const u = m ? UNITS[m[4]!.toLowerCase()] : undefined;
      const price = m ? Number(m[2]!.replace(/,/g, "")) : NaN;
      const qty = m ? Number(m[3]) : NaN;
      if (!m || !u || !Number.isFinite(price) || !(qty > 0) || price > 1e12 || qty > 1e9)
        throw new ToolError(`"${l.slice(0, 40)}": write name, price, size with a unit (g, kg, ml, l, oz, lb, pc).`);
      if (kind && kind !== u[0])
        throw new ToolError("Compare like with like: all by weight, all by volume or all by count.");
      kind = u[0];
      return { name: m[1]!.trim() || "Pack", per: d(price).div(d(qty).mul(u[1])), base: u[2] };
    });
    const sorted = [...packs].sort((a, b) => a.per.cmp(b.per));
    const best = sorted[0]!;
    const more = (p: Dec) => (best.per.isZero() ? "–" : `+${pct(p.div(best.per).minus(1).mul(100))}`);
    return {
      primary: { label: `best value, ${money(best.per)} a ${best.base}`, value: best.name },
      rows: sorted.slice(1).map((p) => [`${p.name} costs more by`, more(p.per)] as [string, string]),
      table: {
        caption: "Per unit",
        head: ["Pack", `Price a ${best.base}`],
        rows: sorted.map((p) => [p.name, money(p.per)]),
      },
    };
  },
  examples: [
    {
      name: "500 g for 120 vs 1 kg for 220",
      input: null,
      expect: (o) =>
        o.primary.value === "Large" && row(o, "Small costs more by") === "+9.09%" && o.table!.rows[1]![1] === "240.00",
    },
    {
      name: "ounces against pounds",
      input: null,
      opts: { items: "A, 4, 16 oz\nB, 7, 2 lb" },
      expect: (o) => o.primary.value === "B",
    },
    {
      name: "edge: per piece",
      input: null,
      opts: { items: "Six, 90, 6 pcs\nDozen, 170, 12 pc" },
      expect: (o) => o.primary.value === "Dozen",
    },
    {
      name: "invalid: grams against litres",
      input: null,
      opts: { items: "A, 1, 100 g\nB, 2, 1 l" },
      error: "like with like",
    },
  ],
});
export default def;
