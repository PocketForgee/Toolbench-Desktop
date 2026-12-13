import { fmtSig } from "../../core/format";
import type { LogRecord } from "../../core/types";
import { logTool, money, n, s } from "../_lib/log";

/** Stock on hand and its latest unit price per item (names match ignoring case), from every movement in date order. */
export function stock(recs: LogRecord[]) {
  const m = new Map<string, { name: string; qty: number; price: number }>();
  for (const r of [...recs].sort((a, b) => a.at - b.at || a.id - b.id)) {
    const name = s(r, "item").trim();
    const k = name.toLowerCase();
    if (!k) continue;
    const it = m.get(k) ?? { name, qty: 0, price: 0 };
    const q = n(r, "qty");
    const move = s(r, "move");
    it.qty = move === "count" ? q : it.qty + (move === "out" ? -q : q);
    if (n(r, "price")) it.price = n(r, "price");
    m.set(k, it);
  }
  return [...m.values()];
}

const def = logTool({
  id: "stock-and-inventory-tracker",
  name: "Stock & Inventory Tracker",
  category: "Business",
  keywords: [
    "inventory tracker",
    "stock register",
    "stock in stock out",
    "shop inventory",
    "low stock",
    "inventory value",
  ],
  about:
    "Record stock coming in, going out and counted. See what's on hand for each item, its value, and what's running low. Export CSV of every movement.",
  log: {
    noun: "stock movement",
    fields: [
      { key: "item", label: "Item", type: "text", required: true, placeholder: "Rice 5 kg bag" },
      {
        key: "move",
        label: "Movement",
        type: "select",
        required: true,
        choices: [
          ["in", "Stock in"],
          ["out", "Stock out"],
          ["count", "Counted (sets the stock)"],
        ],
      },
      { key: "qty", label: "Quantity", type: "number", min: 0, max: 1e9, required: true },
      { key: "price", label: "Unit price", type: "number", min: 0, max: 1e9 },
      { key: "note", label: "Note", type: "text" },
    ],
    line: (r) => `${s(r, "item")} · ${{ in: "+", out: "−", count: "counted " }[s(r, "move")] ?? ""}${n(r, "qty")}`,
    summary(recs) {
      const st = stock(recs);
      const value = st.reduce((a, x) => a + Math.max(0, x.qty) * x.price, 0);
      return [
        ["Items", String(st.length)],
        ["Stock value", money(value)],
        ...[...st]
          .sort((a, b) => a.qty - b.qty)
          .slice(0, 5)
          .map((x): [string, string] => [`${x.name}${x.qty <= 0 ? " (out)" : ""}`, fmtSig(x.qty, 9)]),
      ];
    },
  },
});
export default def;
