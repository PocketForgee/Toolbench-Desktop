import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { amountWords, CUR_FIELD, cur, docSvg, fmt, itemTotals, linesOf, parseRows } from "../_lib/doc";

type Opt = {
  from: string;
  to: string;
  no: string;
  date: string;
  valid: string;
  items: string;
  discount: number;
  tax: number;
  taxName: string;
  cur: string;
  notes: string;
};

// Quantity × rate per line, less a discount, plus one tax rate. Check: 1 × 40,000 + 12 × 500 = 46,000; 18% GST
// 8,280; total 54,280.00.
const def: ToolDef<null, string, Opt> = {
  id: "proforma-invoice",
  name: "Proforma Invoice",
  category: "Business",
  template: "generator",
  image: { name: "proforma-invoice", scale: 2 },
  keywords: ["proforma invoice", "pro forma", "quotation", "advance invoice", "price estimate", "quote for buyer"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A proforma invoice (a priced quote sent before the sale) with items, discount, tax and the total in words. Save it as PNG or SVG.",
  options: {
    defaults: {
      from: "Acme Studio\n12 MG Road, Pune 411001\nhello@acme.example",
      to: "Rao Traders\n4 Park Street, Kolkata 700016",
      no: "PI-2026-014",
      date: "12 Dec 2026",
      valid: "11 Jan 2027",
      items: "Website design, 1, 40000\nHosting (months), 12, 500",
      discount: 0,
      tax: 18,
      taxName: "GST",
      cur: "₹",
      notes: "50% advance with the order, the rest on delivery.",
    },
    fields: [
      { key: "from", label: "From: name, then address lines", type: "text", multiline: true },
      { key: "to", label: "To: name, then address lines", type: "text", multiline: true },
      { key: "no", label: "Proforma number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "valid", label: "Valid until", type: "text" },
      { key: "items", label: "Items: description, qty, rate", type: "text", multiline: true },
      { key: "discount", label: "Discount", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "taxName", label: "Tax name", type: "text", placeholder: "GST, VAT, Sales tax" },
      CUR_FIELD,
      { key: "notes", label: "Terms and notes", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const items = parseRows(o.items, "Items", 2, "description, qty, rate").map((r) => ({
      desc: r.text.join(", "),
      qty: r.n[0]!,
      rate: r.n[1]!,
    }));
    if (!items.length) throw new ToolError("Add at least one item.");
    if (items.some((i) => i.qty < 0 || i.rate < 0)) throw new ToolError("Quantities and rates can't be negative.");
    const c = cur(o.cur);
    const m = fmt(c);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const T = itemTotals(items, num(o.discount, "Discount", 0, 100), taxPct);
    const tn = String(o.taxName ?? "").trim() || "Tax";
    return docSvg({
      title: "Proforma invoice",
      sub: [`No. ${o.no}`, `Date: ${o.date}`, ...(String(o.valid ?? "").trim() ? [`Valid until: ${o.valid}`] : [])],
      from: linesOf(o.from),
      blocks: [{ label: "Quoted to", lines: linesOf(o.to, 6) }],
      head: ["#", "Description", "Qty", "Rate", "Amount"],
      widths: [0.07, 0.47, 0.12, 0.16, 0.18],
      right: [false, false, true, true, true],
      rows: items.map((i, n) => [String(n + 1), i.desc, String(i.qty), m(i.rate), m(i.qty * i.rate)]),
      totals: [
        ["Subtotal", m(T.sub)],
        ...(T.disc.gt(0) ? [[`Discount (${o.discount}%)`, `−${m(T.disc)}`] as [string, string]] : []),
        ...(taxPct ? [[`${tn} (${taxPct}%)`, m(T.tax)] as [string, string]] : []),
        ["Total", m(T.total)],
      ],
      words: amountWords(T.total, c),
      notes: linesOf(o.notes, 4),
      footer: "This is a proforma invoice, not a tax invoice or a demand for payment.",
    });
  },
  examples: [
    {
      name: "two items + 18% GST",
      input: null,
      expect: (s) =>
        s.includes("₹46,000.00") && s.includes("GST (18%)") && s.includes("₹8,280.00") && s.includes("₹54,280.00"),
    },
    {
      name: "with a discount, in dollars",
      input: null,
      opts: { discount: 10, tax: 0, cur: "$" },
      expect: (s) => s.includes("Discount (10%)") && s.includes("$41,400.00") && !s.includes("GST"),
    },
    {
      name: "edge: escapes text",
      input: null,
      opts: { to: "A <B> & Co" },
      expect: (s) => s.includes("A &lt;B&gt; &amp; Co"),
    },
    { name: "invalid: item without a rate", input: null, opts: { items: "Design" }, error: "description, qty, rate" },
  ],
};
export default def;
