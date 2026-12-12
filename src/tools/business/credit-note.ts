import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { amountWords, CUR_FIELD, cur, docSvg, fmt, itemTotals, linesOf, parseRows } from "../_lib/doc";

type Opt = {
  from: string;
  to: string;
  no: string;
  date: string;
  invoice: string;
  reason: string;
  items: string;
  tax: number;
  taxName: string;
  cur: string;
};

// Credit = returned qty × rate + the same tax charged on the invoice. Check: 2 × 1,500 + 1 × 299 = 3,299; 18% →
// 593.82; credit 3,892.82.
const def: ToolDef<null, string, Opt> = {
  id: "credit-note",
  name: "Credit Note",
  category: "Business",
  template: "generator",
  image: { name: "credit-note", scale: 2 },
  keywords: ["credit note", "credit memo", "refund note", "sales return", "invoice correction", "customer credit"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A credit note for returned goods, a price correction or a refund, tied to the original invoice, with tax and the credit in words.",
  options: {
    defaults: {
      from: "Acme Studio\n12 MG Road, Pune 411001",
      to: "Rao Traders\n4 Park Street, Kolkata 700016",
      no: "CN-2026-003",
      date: "12 Dec 2026",
      invoice: "INV-2026-118 of 28 Nov 2026",
      reason: "Goods returned: damaged in transit",
      items: "Laptop stand, 2, 1500\nUSB-C cable, 1, 299",
      tax: 18,
      taxName: "GST",
      cur: "₹",
    },
    fields: [
      { key: "from", label: "Issued by: name, then address lines", type: "text", multiline: true },
      { key: "to", label: "Customer: name, then address lines", type: "text", multiline: true },
      { key: "no", label: "Credit note number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "invoice", label: "Against invoice", type: "text" },
      { key: "reason", label: "Reason", type: "text" },
      { key: "items", label: "Items credited: description, qty, rate", type: "text", multiline: true },
      { key: "tax", label: "Tax on the invoice", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "taxName", label: "Tax name", type: "text" },
      CUR_FIELD,
    ],
  },
  async run(_, o) {
    const items = parseRows(o.items, "Items", 2, "description, qty, rate").map((r) => ({
      desc: r.text.join(", "),
      qty: r.n[0]!,
      rate: r.n[1]!,
    }));
    if (!items.length) throw new ToolError("Add at least one item.");
    if (items.some((i) => i.qty <= 0 || i.rate < 0))
      throw new ToolError("Quantities must be above 0 and rates can't be negative.");
    const c = cur(o.cur);
    const m = fmt(c);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const T = itemTotals(items, 0, taxPct);
    return docSvg({
      title: "Credit note",
      sub: [`No. ${o.no}`, `Date: ${o.date}`, `Against invoice: ${o.invoice}`],
      from: linesOf(o.from),
      blocks: [{ label: "Credited to", lines: linesOf(o.to, 6) }],
      head: ["#", "Description", "Qty", "Rate", "Amount"],
      widths: [0.07, 0.47, 0.12, 0.16, 0.18],
      right: [false, false, true, true, true],
      rows: items.map((i, n) => [String(n + 1), i.desc, String(i.qty), m(i.rate), m(i.qty * i.rate)]),
      totals: [
        ["Value", m(T.sub)],
        ...(taxPct ? [[`${String(o.taxName ?? "").trim() || "Tax"} (${taxPct}%)`, m(T.tax)] as [string, string]] : []),
        ["Total credit", m(T.total)],
      ],
      words: amountWords(T.total, c),
      notes: [`Reason: ${o.reason}`, "This amount is credited to your account against the invoice above."],
      signature: ["Authorised signatory"],
    });
  },
  examples: [
    {
      name: "two returned items",
      input: null,
      expect: (s) =>
        s.includes("₹3,299.00") && s.includes("₹593.82") && s.includes("₹3,892.82") && s.includes("INV-2026-118"),
    },
    {
      name: "no tax",
      input: null,
      opts: { tax: 0, cur: "£" },
      expect: (s) => s.includes("£3,299.00") && s.includes("pounds"),
    },
    {
      name: "edge: price correction of 1 unit",
      input: null,
      opts: { items: "Rate correction, 1, 0.5", tax: 0, cur: "$" },
      expect: (s) => s.includes("Zero dollars and fifty cents only"),
    },
    { name: "invalid: zero quantity", input: null, opts: { items: "Stand, 0, 1500" }, error: "above 0" },
  ],
};
export default def;
