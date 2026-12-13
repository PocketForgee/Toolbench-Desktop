import { num } from "../_lib/calc";
import { amountWords, CUR_FIELD, cur, fmt, itemTotals, linesOf } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";
import { items } from "./invoice-generator";

type Opt = {
  buyer: string;
  vendor: string;
  shipTo: string;
  no: string;
  date: string;
  deliver: string;
  items: string;
  tax: number;
  taxName: string;
  cur: string;
  terms: string;
};

// Check: 50 × 240 + 10 × 1,150 = 23,500; 12% GST 2,820; total 26,320.00.
export default docTool<Opt>({
  id: "purchase-order-generator",
  name: "Purchase Order Generator",
  keywords: ["purchase order", "po generator", "order to supplier", "vendor order form", "po pdf"],
  about:
    "A purchase order to a supplier: what you are buying, quantities, agreed prices, tax, where and when to deliver, and your terms. Save it as a PDF or PNG.",
  options: {
    defaults: {
      buyer: "Nova Labs Pvt Ltd\n3rd Floor, Tech Park, Hyderabad 500081",
      vendor: "Prime Supplies\n88 Industrial Area, Secunderabad",
      shipTo: "Nova Labs, Gate 2 stores",
      no: "PO-2026-118",
      date: "12 Dec 2026",
      deliver: "20 Dec 2026",
      items: "A4 paper ream, 50, 240\nToner cartridge, 10, 1150",
      tax: 12,
      taxName: "GST",
      cur: "₹",
      terms: "Payment 30 days after delivery.\nQuote the PO number on your invoice.",
    },
    fields: [
      { key: "buyer", label: "Buyer: name, then address lines", type: "text", multiline: true },
      { key: "vendor", label: "Supplier: name, then address lines", type: "text", multiline: true },
      { key: "shipTo", label: "Deliver to", type: "text", multiline: true },
      { key: "no", label: "PO number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "deliver", label: "Deliver by", type: "text" },
      { key: "items", label: "Items: description, qty, unit price", type: "text", multiline: true },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "taxName", label: "Tax name", type: "text" },
      CUR_FIELD,
      { key: "terms", label: "Terms", type: "text", multiline: true },
    ],
  },
  file: (o) => `Purchase order ${o.no}`,
  spec(o) {
    const list = items(o.items);
    const c = cur(o.cur);
    const m = fmt(c);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const T = itemTotals(list, 0, taxPct);
    const tn = String(o.taxName ?? "").trim() || "Tax";
    const ship = linesOf(o.shipTo, 5);
    return {
      title: "Purchase order",
      sub: [
        `PO No. ${o.no}`,
        `Date: ${o.date}`,
        ...(String(o.deliver ?? "").trim() ? [`Deliver by: ${o.deliver}`] : []),
      ],
      from: linesOf(o.buyer),
      blocks: [
        { label: "Supplier", lines: linesOf(o.vendor, 6) },
        ...(ship.length ? [{ label: "Deliver to", lines: ship }] : []),
      ],
      head: ["#", "Description", "Qty", "Unit price", "Amount"],
      widths: [0.07, 0.45, 0.12, 0.18, 0.18],
      right: [false, false, true, true, true],
      rows: list.map((i, n) => [String(n + 1), i.desc, String(i.qty), m(i.rate), m(d(i.qty).mul(i.rate))]),
      totals: [
        ["Subtotal", m(T.sub)],
        ...(taxPct ? [[`${tn} (${taxPct}%)`, m(T.tax)] as [string, string]] : []),
        ["Order total", m(T.total)],
      ],
      words: amountWords(T.total, c),
      notes: linesOf(o.terms, 5),
      signature: ["Authorised signatory"],
    };
  },
  examples: [
    {
      name: "two lines + 12% GST",
      input: null,
      expect: (s) => s.includes("₹23,500.00") && s.includes("₹2,820.00") && s.includes("₹26,320.00"),
    },
    {
      name: "no tax, in pounds",
      input: null,
      opts: { tax: 0, cur: "£" },
      expect: (s) => s.includes("£23,500.00") && !s.includes("GST"),
    },
    { name: "edge: no delivery address", input: null, opts: { shipTo: "" }, expect: (s) => !s.includes("Deliver to") },
    { name: "invalid: tax over 100", input: null, opts: { tax: 150 }, error: "Tax" },
  ],
});
