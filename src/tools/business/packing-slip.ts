import { ToolError, type ToolDef } from "../../core/types";
import { cut, docSvg, linesOf } from "../_lib/doc";

type Opt = {
  from: string;
  to: string;
  order: string;
  date: string;
  items: string;
  carrier: string;
  tracking: string;
  weight: string;
  note: string;
};

// Packing slip: no prices, so it can travel in the box. Lines "item, SKU, qty" or "item, qty". Check: 2 + 1 + 3 =
// 6 units in 3 lines.
const def: ToolDef<null, string, Opt> = {
  id: "packing-slip",
  name: "Packing Slip",
  category: "Business",
  template: "generator",
  image: { name: "packing-slip", scale: 2 },
  keywords: ["packing slip", "packing list", "delivery note", "shipping slip", "order slip", "dispatch note"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A packing slip for an order: ship-from and ship-to, items with SKU and quantity and a tick column for the packer, no prices.",
  options: {
    defaults: {
      from: "Acme Store\n12 MG Road, Pune 411001",
      to: "Diya Mehta\nFlat 3B, Sea View, Bandra\nMumbai 400050\n+91 98200 00000",
      order: "#10482",
      date: "12 Dec 2026",
      items: "Ceramic mug, blue, MUG-01-BL, 2\nCoaster set, CST-04, 1\nTea sampler, TEA-12, 3",
      carrier: "Delhivery",
      tracking: "",
      weight: "1.8 kg",
      note: "Thank you for your order. Questions? Reply to your order email.",
    },
    fields: [
      { key: "from", label: "Ship from", type: "text", multiline: true },
      { key: "to", label: "Ship to", type: "text", multiline: true },
      { key: "order", label: "Order number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "items", label: "Items: item, SKU (optional), qty", type: "text", multiline: true },
      { key: "carrier", label: "Carrier", type: "text" },
      { key: "tracking", label: "Tracking number", type: "text" },
      { key: "weight", label: "Parcel weight", type: "text" },
      { key: "note", label: "Note to the customer", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const items = String(o.items ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const parts = l.split(l.includes("|") ? "|" : ",").map((p) => p.trim());
        const q = Number(parts.at(-1));
        if (parts.length < 2 || !Number.isInteger(q) || q < 1 || q > 1e6)
          throw new ToolError(`Items: write each line as item, SKU, qty ("${cut(l, 30)}").`);
        const rest = parts.slice(0, -1);
        const sku =
          rest.length >= 2 && /^[\w./-]{2,24}$/.test(rest.at(-1)!) && /\d|-/.test(rest.at(-1)!) ? rest.pop()! : "";
        return { item: rest.join(", "), sku, q };
      });
    if (!items.length) throw new ToolError("Add at least one item.");
    if (items.length > 40) throw new ToolError("Up to 40 lines.");
    const units = items.reduce((a, i) => a + i.q, 0);
    const ship = [
      o.carrier && `Carrier: ${o.carrier}`,
      o.tracking && `Tracking: ${o.tracking}`,
      o.weight && `Weight: ${o.weight}`,
    ].filter(Boolean) as string[];
    return docSvg({
      title: "Packing slip",
      sub: [`Order ${o.order}`, `Date: ${o.date}`, ...ship],
      from: linesOf(o.from),
      blocks: [{ label: "Ship to", lines: linesOf(o.to, 6) }],
      head: ["#", "Item", "SKU", "Qty", "Packed"],
      widths: [0.07, 0.5, 0.2, 0.1, 0.13],
      right: [false, false, false, true, true],
      rows: items.map((i, n) => [String(n + 1), i.item, i.sku, String(i.q), "☐"]),
      totals: [
        ["Lines", String(items.length)],
        ["Total units", String(units)],
      ],
      notes: linesOf(o.note, 3),
      signature: ["Packed by", "Checked by"],
    });
  },
  examples: [
    {
      name: "3 lines, 6 units",
      input: null,
      expect: (s) =>
        s.includes("Total units") && s.includes(">6<") && s.includes("MUG-01-BL") && s.includes("Ceramic mug, blue"),
    },
    { name: "no prices on it", input: null, expect: (s) => !/[₹$£€]\d/.test(s) },
    {
      name: "edge: items without SKU",
      input: null,
      opts: { items: "Gift card, 1" },
      expect: (s) => s.includes("Gift card") && s.includes(">1<"),
    },
    { name: "invalid: no quantity", input: null, opts: { items: "Mug" }, error: "item, SKU, qty" },
  ],
};
export default def;
