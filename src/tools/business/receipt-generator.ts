import { ToolError } from "../../core/types";
import { amountWords, CUR_FIELD, cur, fmt, linesOf, parseRows } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";

type Opt = {
  from: string;
  payer: string;
  no: string;
  date: string;
  items: string;
  method: string;
  ref: string;
  cur: string;
  notes: string;
};

// Lines of "what for, amount"; the receipt total is their sum. Check: 1,500 + 350 = 1,850.00.
export default docTool<Opt>({
  id: "receipt-generator",
  name: "Receipt Generator",
  keywords: ["receipt generator", "payment receipt", "cash receipt", "money received slip", "receipt pdf"],
  about:
    "A receipt for money you received: who paid, what for, how (cash, UPI, card, bank), a reference and the total in words. Save it as a PDF or PNG.",
  options: {
    defaults: {
      from: "Meera Tutors\n7 Lake View Road, Bengaluru 560001",
      payer: "Arjun Shah",
      no: "R-0187",
      date: "12 Dec 2026",
      items: "Maths tuition, December, 1500\nWorkbook, 350",
      method: "UPI",
      ref: "UPI ref 334455667788",
      cur: "₹",
      notes: "Thank you.",
    },
    fields: [
      { key: "from", label: "Received by: name, then address lines", type: "text", multiline: true },
      { key: "payer", label: "Received from", type: "text" },
      { key: "no", label: "Receipt number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "items", label: "Paid for: description, amount", type: "text", multiline: true },
      {
        key: "method",
        label: "Paid by",
        type: "segmented",
        choices: [
          ["Cash", "Cash"],
          ["UPI", "UPI"],
          ["Card", "Card"],
          ["Bank transfer", "Bank"],
          ["Cheque", "Cheque"],
        ],
      },
      { key: "ref", label: "Reference (optional)", type: "text" },
      CUR_FIELD,
      { key: "notes", label: "Notes", type: "text", multiline: true },
    ],
  },
  file: (o) => `Receipt ${o.no}`,
  spec(o) {
    const rows = parseRows(o.items, "Paid for", 1, "description, amount");
    if (!rows.length) throw new ToolError("Add what the payment was for.");
    if (rows.some((r) => r.n[0]! <= 0)) throw new ToolError("Amounts must be more than zero.");
    const payer = String(o.payer ?? "").trim();
    if (!payer) throw new ToolError("Add who paid.");
    const c = cur(o.cur);
    const m = fmt(c);
    const total = rows.reduce((a, r) => a.plus(d(r.n[0]!)), d(0));
    return {
      title: "Receipt",
      sub: [`No. ${o.no}`, `Date: ${o.date}`],
      from: linesOf(o.from),
      blocks: [
        { label: "Received from", lines: [payer] },
        {
          label: "Paid by",
          lines: [String(o.method ?? "Cash"), ...(String(o.ref ?? "").trim() ? [String(o.ref).trim()] : [])],
        },
      ],
      head: ["#", "For", "Amount"],
      widths: [0.08, 0.67, 0.25],
      right: [false, false, true],
      rows: rows.map((r, i) => [String(i + 1), r.text.join(", "), m(r.n[0]!)]),
      totals: [["Total received", m(total)]],
      words: amountWords(total, c),
      notes: linesOf(o.notes, 3),
      signature: ["Received by"],
    };
  },
  examples: [
    {
      name: "two lines, UPI",
      input: null,
      expect: (s) => s.includes("₹1,850.00") && s.includes("UPI ref 334455667788"),
    },
    {
      name: "cash in dollars",
      input: null,
      opts: { items: "Rent, 900", method: "Cash", cur: "$", ref: "" },
      expect: (s) => s.includes("$900.00") && s.includes("Nine hundred dollars"),
    },
    { name: "edge: escapes the payer", input: null, opts: { payer: "A & B" }, expect: (s) => s.includes("A &amp; B") },
    { name: "invalid: no payer", input: null, opts: { payer: " " }, error: "who paid" },
  ],
});
