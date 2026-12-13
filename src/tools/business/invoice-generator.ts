import { ToolError } from "../../core/types";
import { num } from "../_lib/calc";
import { amountWords, CUR_FIELD, cur, fmt, itemTotals, linesOf, parseRows } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";

type Opt = {
  from: string;
  to: string;
  shipTo: string;
  no: string;
  date: string;
  due: string;
  items: string;
  discount: number;
  tax: number;
  taxName: string;
  paid: number;
  cur: string;
  notes: string;
};

/** Description, qty, rate lines; shared by the invoice-like generators. */
export function items(text: unknown) {
  const out = parseRows(text, "Items", 2, "description, qty, rate").map((r) => ({
    desc: r.text.join(", "),
    qty: r.n[0]!,
    rate: r.n[1]!,
  }));
  if (!out.length) throw new ToolError("Add at least one item.");
  if (out.some((i) => i.qty < 0 || i.rate < 0)) throw new ToolError("Quantities and rates can't be negative.");
  return out;
}

// Check: 1 × 40,000 + 12 × 500 = 46,000; 18% GST 8,280; total 54,280; paid 20,000 leaves 34,280.00 due.
export default docTool<Opt>({
  id: "invoice-generator",
  name: "Invoice Generator",
  keywords: ["invoice generator", "make an invoice", "bill a client", "freelance invoice pdf", "invoice template"],
  about:
    "An invoice with your details, the client's, items, discount, tax, amount paid and the balance due, with the total in words. Save it as a PDF with real, searchable text, or as PNG.",
  options: {
    defaults: {
      from: "Acme Studio\n12 MG Road, Pune 411001\nhello@acme.example",
      to: "Rao Traders\n4 Park Street, Kolkata 700016",
      shipTo: "",
      no: "INV-2026-042",
      date: "12 Dec 2026",
      due: "26 Dec 2026",
      items: "Website design, 1, 40000\nHosting (months), 12, 500",
      discount: 0,
      tax: 18,
      taxName: "GST",
      paid: 0,
      cur: "₹",
      notes: "Bank transfer to Acme Studio, A/C 0123456789, IFSC HDFC0000123.",
    },
    fields: [
      { key: "from", label: "From: name, then address lines", type: "text", multiline: true },
      { key: "to", label: "Bill to: name, then address lines", type: "text", multiline: true },
      { key: "shipTo", label: "Ship to (optional)", type: "text", multiline: true },
      { key: "no", label: "Invoice number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "due", label: "Due date", type: "text" },
      { key: "items", label: "Items: description, qty, rate", type: "text", multiline: true },
      { key: "discount", label: "Discount", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "taxName", label: "Tax name", type: "text", placeholder: "GST, VAT, Sales tax" },
      { key: "paid", label: "Already paid", type: "number", min: 0, step: 0.01 },
      CUR_FIELD,
      { key: "notes", label: "Payment details and notes", type: "text", multiline: true },
    ],
  },
  file: (o) => `Invoice ${o.no}`,
  spec(o) {
    const list = items(o.items);
    const c = cur(o.cur);
    const m = fmt(c);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const T = itemTotals(list, num(o.discount, "Discount", 0, 100), taxPct);
    const paid = d(num(o.paid ?? 0, "Already paid", 0, 1e12));
    const due = T.total.minus(paid);
    const tn = String(o.taxName ?? "").trim() || "Tax";
    const ship = linesOf(o.shipTo, 6);
    return {
      title: "Invoice",
      sub: [`No. ${o.no}`, `Date: ${o.date}`, ...(String(o.due ?? "").trim() ? [`Due: ${o.due}`] : [])],
      from: linesOf(o.from),
      blocks: [
        { label: "Bill to", lines: linesOf(o.to, 6) },
        ...(ship.length ? [{ label: "Ship to", lines: ship }] : []),
      ],
      head: ["#", "Description", "Qty", "Rate", "Amount"],
      widths: [0.07, 0.47, 0.12, 0.16, 0.18],
      right: [false, false, true, true, true],
      rows: list.map((i, n) => [String(n + 1), i.desc, String(i.qty), m(i.rate), m(d(i.qty).mul(i.rate))]),
      totals: [
        ["Subtotal", m(T.sub)],
        ...(T.disc.gt(0) ? [[`Discount (${o.discount}%)`, `−${m(T.disc)}`] as [string, string]] : []),
        ...(taxPct ? [[`${tn} (${taxPct}%)`, m(T.tax)] as [string, string]] : []),
        ...(paid.gt(0) ? [["Total", m(T.total)] as [string, string], ["Paid", `−${m(paid)}`] as [string, string]] : []),
        [paid.gt(0) ? "Balance due" : "Total", m(due)],
      ],
      words: amountWords(due.abs(), c),
      notes: linesOf(o.notes, 4),
    };
  },
  examples: [
    {
      name: "two items + 18% GST",
      input: null,
      expect: (s) => s.includes("₹46,000.00") && s.includes("₹8,280.00") && s.includes("₹54,280.00"),
    },
    {
      name: "part paid shows the balance due",
      input: null,
      opts: { paid: 20000 },
      expect: (s) => s.includes("Balance due") && s.includes("₹34,280.00") && s.includes("Thirty-four thousand"),
    },
    {
      name: "edge: ship-to block",
      input: null,
      opts: { shipTo: "Warehouse 3\nHowrah" },
      expect: (s) => s.includes("Ship to"),
    },
    { name: "invalid: negative rate", input: null, opts: { items: "Design, 1, −5" }, error: "negative" },
  ],
});
