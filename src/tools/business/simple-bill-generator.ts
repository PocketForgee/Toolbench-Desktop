import { num } from "../_lib/calc";
import { amountWords, CUR_FIELD, cur, fmt, itemTotals, linesOf } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";
import { items } from "./invoice-generator";

type Opt = {
  shop: string;
  customer: string;
  no: string;
  date: string;
  items: string;
  tax: number;
  round: boolean;
  cur: string;
};

// A shop bill (cash memo). Check: 2 × 45.50 + 1 × 120 = 211.00; rounded to 211, no change. 3 × 33.33 = 99.99 → round off +0.01.
export default docTool<Opt>({
  id: "simple-bill-generator",
  name: "Simple Bill Generator",
  keywords: ["simple bill", "cash memo", "shop bill", "kirana bill", "bill book"],
  about:
    "A quick shop bill or cash memo: items with quantity and rate, an optional tax, and the total rounded to the nearest whole amount if you like. Save it as a PDF or PNG.",
  options: {
    defaults: {
      shop: "Sai General Stores\nShop 4, Market Road, Nashik",
      customer: "",
      no: "1042",
      date: "12 Dec 2026",
      items: "Rice 1 kg, 2, 45.50\nCooking oil 1 L, 1, 120",
      tax: 0,
      round: true,
      cur: "₹",
    },
    fields: [
      { key: "shop", label: "Shop: name, then address lines", type: "text", multiline: true },
      { key: "customer", label: "Customer (optional)", type: "text" },
      { key: "no", label: "Bill number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "items", label: "Items: name, qty, rate", type: "text", multiline: true },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.01, unit: "%" },
      { key: "round", label: "Round the total", type: "toggle" },
      CUR_FIELD,
    ],
  },
  file: (o) => `Bill ${o.no}`,
  spec(o) {
    const list = items(o.items);
    const c = cur(o.cur);
    const m = fmt(c);
    const taxPct = num(o.tax, "Tax", 0, 100);
    const T = itemTotals(list, 0, taxPct);
    const total = o.round ? T.total.toDecimalPlaces(0) : T.total;
    const off = total.minus(T.total);
    const customer = String(o.customer ?? "").trim();
    return {
      title: "Bill",
      sub: [`No. ${o.no}`, `Date: ${o.date}`],
      from: linesOf(o.shop),
      blocks: customer ? [{ label: "Customer", lines: [customer] }] : [],
      head: ["#", "Item", "Qty", "Rate", "Amount"],
      widths: [0.07, 0.47, 0.12, 0.16, 0.18],
      right: [false, false, true, true, true],
      rows: list.map((i, n) => [String(n + 1), i.desc, String(i.qty), m(i.rate), m(d(i.qty).mul(i.rate))]),
      totals: [
        ...(taxPct
          ? [["Subtotal", m(T.sub)] as [string, string], [`Tax (${taxPct}%)`, m(T.tax)] as [string, string]]
          : []),
        ...(off.isZero() ? [] : [["Round off", `${off.lt(0) ? "−" : "+"}${m(off.abs())}`] as [string, string]]),
        ["Total", m(total)],
      ],
      words: amountWords(total, c),
      footer: "Thank you, visit again.",
    };
  },
  examples: [
    {
      name: "two items",
      input: null,
      expect: (s) => s.includes("₹91.00") && s.includes("₹211.00") && !s.includes("Round off"),
    },
    {
      name: "round off a paisa",
      input: null,
      opts: { items: "Soap, 3, 33.33" },
      expect: (s) => s.includes("Round off") && s.includes("+₹0.01") && s.includes("₹100.00"),
    },
    {
      name: "edge: no rounding keeps paise",
      input: null,
      opts: { items: "Soap, 3, 33.33", round: false },
      expect: (s) => s.includes("₹99.99"),
    },
    { name: "invalid: bad line", input: null, opts: { items: "Rice" }, error: "description, qty, rate" },
  ],
});
