import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d } from "../_lib/fin";
import { money, pct } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { sales: number; mode: string; rate: number; tiers: string; base: number };

/** "10000: 2" lines: the rate applies from the previous limit up to this one; a last line "above: 8". */
export function parseTiers(text: string) {
  const out: { upTo: Dec | null; rate: Dec }[] = [];
  for (const raw of String(text ?? "").split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(above|[\d.]+)\s*[:=,]\s*([\d.]+)\s*%?$/i.exec(l.replace(/(\d),(?=\d{3})/g, "$1"));
    if (!m)
      throw new ToolError(`Write each tier as "limit: rate", and the last as "above: rate" ("${l.slice(0, 30)}").`);
    const limit = m[1]!.toLowerCase() === "above" ? null : d(m[1]!);
    const rate = d(m[2]!);
    if (rate.gt(100)) throw new ToolError("A rate can't be over 100%.");
    if (limit && out.length && (out.at(-1)!.upTo === null || limit.lte(out.at(-1)!.upTo!)))
      throw new ToolError("List the tiers from the lowest limit up.");
    out.push({ upTo: limit, rate });
  }
  if (!out.length) throw new ToolError("Add at least one tier.");
  return out;
}

// Flat: sales × rate. Tiered (marginal, like tax slabs): each slice of sales earns its own rate. Cross-checks:
// 50,000 at 5% → 2,500; 60,000 on 0–10,000 at 2%, 10,000–50,000 at 5%, above at 8% → 200 + 2,000 + 800 = 3,000,
// effective 5%.
const def = calc<Opt>({
  id: "commission-calculator",
  name: "Commission Calculator",
  category: "Business",
  keywords: [
    "commission calculator",
    "sales commission",
    "tiered commission",
    "commission rate",
    "agent commission",
    "base plus commission",
  ],
  about: "Sales commission at a flat rate or in tiers where each slice of sales earns its own rate, plus any base pay.",
  options: {
    defaults: { sales: 50000, mode: "flat", rate: 5, tiers: "10000: 2\n50000: 5\nabove: 8", base: 0 },
    fields: [
      { key: "sales", label: "Sales", type: "number", min: 0, max: 1e13 },
      {
        key: "mode",
        label: "Rate",
        type: "segmented",
        choices: [
          ["flat", "Flat"],
          ["tiers", "Tiered"],
        ],
      },
      {
        key: "rate",
        label: "Commission rate",
        type: "number",
        min: 0,
        max: 100,
        step: 0.01,
        unit: "%",
        when: (o) => o.mode !== "tiers",
      },
      {
        key: "tiers",
        label: "Tiers: up to limit, rate %",
        type: "text",
        multiline: true,
        when: (o) => o.mode === "tiers",
      },
      { key: "base", label: "Base pay", type: "number", min: 0, max: 1e12 },
    ],
  },
  async run(_, o) {
    const sales = amount(o.sales, "Sales");
    let com = d(0);
    const table: string[][] = [];
    if (o.mode === "tiers") {
      let from = d(0);
      for (const t of parseTiers(o.tiers)) {
        const to = t.upTo ?? sales;
        const slice = Math.max(0, Math.min(sales.toNumber(), to.toNumber()) - from.toNumber());
        const part = d(slice).mul(t.rate).div(100);
        com = com.plus(part);
        table.push([`${money(from)} – ${t.upTo ? money(t.upTo) : "above"}`, `${t.rate}%`, money(part)]);
        if (!t.upTo) break;
        from = t.upTo;
      }
    } else com = sales.mul(amount(o.rate, "Rate", 0, 100)).div(100);
    const base = amount(o.base, "Base pay", 0, 1e12);
    return {
      primary: { label: "commission", value: money(com) },
      rows: [
        ["Effective rate", sales.gt(0) ? pct(com.div(sales).mul(100)) : "—"],
        ...(base.gt(0) ? [["Total pay", money(com.plus(base))] as [string, string]] : []),
      ],
      ...(table.length
        ? { table: { caption: "By tier", head: ["Sales slice", "Rate", "Commission"], rows: table } }
        : {}),
    };
  },
  examples: [
    { name: "50,000 at 5%", input: null, expect: (o) => o.primary.value === "2,500.00" },
    {
      name: "tiered on 60,000",
      input: null,
      opts: { mode: "tiers", sales: 60000 },
      expect: (o) => o.primary.value === "3,000.00" && row(o, "Effective rate") === "5.00%",
    },
    {
      name: "edge: sales inside the first tier",
      input: null,
      opts: { mode: "tiers", sales: 5000, base: 1000 },
      expect: (o) => o.primary.value === "100.00" && row(o, "Total pay") === "1,100.00",
    },
    {
      name: "invalid: tiers out of order",
      input: null,
      opts: { mode: "tiers", tiers: "5000: 2\n1000: 3" },
      error: "lowest limit",
    },
  ],
});
export default def;
