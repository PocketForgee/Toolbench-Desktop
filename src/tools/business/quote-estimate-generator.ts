import { num } from "../_lib/calc";
import { amountWords, CUR_FIELD, cur, fmt, itemTotals, linesOf } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";
import { items } from "./invoice-generator";

type Opt = {
  kind: string;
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
  terms: string;
};

// Same sums as the invoice: 46,000 + 18% = 54,280.00.
export default docTool<Opt>({
  id: "quote-estimate-generator",
  name: "Quote / Estimate Generator",
  keywords: ["quote generator", "estimate generator", "price quote", "job estimate", "quotation pdf"],
  about:
    "A quote (a fixed price) or an estimate (a likely price) with items, discount, tax, how long it is valid and your terms. Save it as a PDF or PNG.",
  options: {
    defaults: {
      kind: "Quote",
      from: "Shree Interiors\n21 Station Road, Ahmedabad 380001",
      to: "Neha Joshi\nFlat 402, Sun Towers, Ahmedabad",
      no: "Q-2026-031",
      date: "12 Dec 2026",
      valid: "30 days",
      items: "Modular kitchen, 1, 40000\nPainting (sq ft), 12, 500",
      discount: 0,
      tax: 18,
      taxName: "GST",
      cur: "₹",
      terms: "40% advance to start; the rest on completion.\nPrices include material and labour.",
    },
    fields: [
      {
        key: "kind",
        label: "Type",
        type: "segmented",
        choices: [
          ["Quote", "Quote"],
          ["Estimate", "Estimate"],
        ],
      },
      { key: "from", label: "From: name, then address lines", type: "text", multiline: true },
      { key: "to", label: "For: name, then address lines", type: "text", multiline: true },
      { key: "no", label: "Number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "valid", label: "Valid for", type: "text" },
      { key: "items", label: "Items: description, qty, rate", type: "text", multiline: true },
      { key: "discount", label: "Discount", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "taxName", label: "Tax name", type: "text" },
      CUR_FIELD,
      { key: "terms", label: "Terms", type: "text", multiline: true },
    ],
  },
  file: (o) => `${o.kind === "Estimate" ? "Estimate" : "Quote"} ${o.no}`,
  spec(o) {
    const list = items(o.items);
    const c = cur(o.cur);
    const m = fmt(c);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const T = itemTotals(list, num(o.discount, "Discount", 0, 100), taxPct);
    const est = o.kind === "Estimate";
    const tn = String(o.taxName ?? "").trim() || "Tax";
    return {
      title: est ? "Estimate" : "Quote",
      sub: [`No. ${o.no}`, `Date: ${o.date}`, ...(String(o.valid ?? "").trim() ? [`Valid for: ${o.valid}`] : [])],
      from: linesOf(o.from),
      blocks: [{ label: "Prepared for", lines: linesOf(o.to, 6) }],
      head: ["#", "Description", "Qty", "Rate", "Amount"],
      widths: [0.07, 0.47, 0.12, 0.16, 0.18],
      right: [false, false, true, true, true],
      rows: list.map((i, n) => [String(n + 1), i.desc, String(i.qty), m(i.rate), m(d(i.qty).mul(i.rate))]),
      totals: [
        ["Subtotal", m(T.sub)],
        ...(T.disc.gt(0) ? [[`Discount (${o.discount}%)`, `−${m(T.disc)}`] as [string, string]] : []),
        ...(taxPct ? [[`${tn} (${taxPct}%)`, m(T.tax)] as [string, string]] : []),
        [est ? "Estimated total" : "Total", m(T.total)],
      ],
      words: amountWords(T.total, c),
      notes: linesOf(o.terms, 5),
      footer: est
        ? "An estimate: the final price may change if the work changes."
        : "This quote is a fixed price for the work listed.",
      signature: ["Accepted by (name, date)"],
    };
  },
  examples: [
    { name: "quote with GST", input: null, expect: (s) => s.includes("₹54,280.00") && s.includes("Quote") },
    {
      name: "estimate wording",
      input: null,
      opts: { kind: "Estimate", tax: 0 },
      expect: (s) => s.includes("Estimated total") && s.includes("₹46,000.00"),
    },
    {
      name: "edge: 10% discount",
      input: null,
      opts: { discount: 10, tax: 0 },
      expect: (s) => s.includes("₹41,400.00"),
    },
    { name: "invalid: no items", input: null, opts: { items: "" }, error: "at least one item" },
  ],
});
