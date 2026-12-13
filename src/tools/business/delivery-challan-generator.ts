import { ToolError } from "../../core/types";
import { CUR_FIELD, cur, fmt, linesOf, parseRows } from "../_lib/doc";
import { docTool } from "../_lib/docpdf";
import { d } from "../_lib/fin";

type Opt = {
  from: string;
  to: string;
  no: string;
  date: string;
  vehicle: string;
  reason: string;
  items: string;
  cur: string;
  notes: string;
};

// Goods moved without a sale (job work, approval, branch transfer) travel with a challan (CGST Rule 55).
// Lines are "description, HSN, qty, value". Check: 2 + 5 = 7 pieces; 45,000 + 6,000 = 51,000.00.
export default docTool<Opt>({
  id: "delivery-challan-generator",
  name: "Delivery Challan Generator",
  region: "IN",
  keywords: ["delivery challan", "challan format", "job work challan", "goods dispatch note", "rule 55 challan"],
  about:
    "A delivery challan for goods that move without a sale (job work, supply on approval, branch transfer), with HSN codes, quantities, value, the vehicle number and signatures for both sides. Save it as a PDF or PNG.",
  options: {
    defaults: {
      from: "Kiran Engineering\nGSTIN 27AAAAA0000A1Z5\nPlot 9, MIDC Bhosari, Pune 411026",
      to: "Patil Fabricators\nGSTIN 27BBBBB1111B1Z2\nChakan, Pune",
      no: "DC-0219",
      date: "12 Dec 2026",
      vehicle: "MH 12 AB 3456",
      reason: "Job work",
      items: "Laser cut steel plates, 7208, 2, 45000\nMachined flanges, 7307, 5, 6000",
      cur: "₹",
      notes: "Goods to be returned after job work.",
    },
    fields: [
      { key: "from", label: "Consignor: name, GSTIN, address", type: "text", multiline: true },
      { key: "to", label: "Consignee: name, GSTIN, address", type: "text", multiline: true },
      { key: "no", label: "Challan number", type: "text" },
      { key: "date", label: "Date", type: "text" },
      { key: "vehicle", label: "Vehicle number", type: "text" },
      {
        key: "reason",
        label: "Reason",
        type: "select",
        choices: [
          ["Job work", "Job work"],
          ["Supply on approval", "Supply on approval"],
          ["Branch transfer", "Branch transfer"],
          ["Sale (invoice to follow)", "Sale (invoice to follow)"],
          ["Exhibition or demo", "Exhibition or demo"],
          ["Other", "Other"],
        ],
      },
      { key: "items", label: "Goods: description, HSN, qty, value", type: "text", multiline: true },
      CUR_FIELD,
      { key: "notes", label: "Notes", type: "text", multiline: true },
    ],
  },
  file: (o) => `Delivery challan ${o.no}`,
  spec(o) {
    const rows = parseRows(o.items, "Goods", 3, "description, HSN, qty, value");
    if (!rows.length) throw new ToolError("Add at least one line of goods.");
    if (rows.some((r) => r.n[1]! < 0 || r.n[2]! < 0)) throw new ToolError("Quantities and values can't be negative.");
    if (rows.some((r) => !Number.isInteger(r.n[0]) || r.n[0]! < 0))
      throw new ToolError("An HSN code is whole digits, like 7208.");
    const m = fmt(cur(o.cur));
    const qty = rows.reduce((a, r) => a.plus(d(r.n[1]!)), d(0));
    const value = rows.reduce((a, r) => a.plus(d(r.n[2]!)), d(0));
    return {
      title: "Delivery challan",
      sub: [`No. ${o.no}`, `Date: ${o.date}`, ...(String(o.vehicle ?? "").trim() ? [`Vehicle: ${o.vehicle}`] : [])],
      from: linesOf(o.from),
      blocks: [
        { label: "Consignee", lines: linesOf(o.to, 6) },
        { label: "Reason", lines: [String(o.reason ?? "Other")] },
      ],
      head: ["#", "Description", "HSN", "Qty", "Value"],
      widths: [0.07, 0.45, 0.14, 0.12, 0.22],
      right: [false, false, false, true, true],
      rows: rows.map((r, i) => [String(i + 1), r.text.join(", "), String(r.n[0]), String(r.n[1]), m(r.n[2]!)]),
      totals: [
        ["Total quantity", qty.toString()],
        ["Total value", m(value)],
      ],
      notes: linesOf(o.notes, 4),
      signature: ["Received by (name, date)", "For the consignor"],
      footer: o.reason === "Sale (invoice to follow)" ? "A tax invoice will follow." : "Not for sale.",
    };
  },
  examples: [
    {
      name: "job work",
      input: null,
      expect: (s) => s.includes("7208") && s.includes(">7<") && s.includes("₹51,000.00") && s.includes("Not for sale"),
    },
    {
      name: "sale with invoice to follow",
      input: null,
      opts: { reason: "Sale (invoice to follow)" },
      expect: (s) => s.includes("A tax invoice will follow"),
    },
    { name: "edge: vehicle left blank", input: null, opts: { vehicle: "" }, expect: (s) => !s.includes("Vehicle:") },
    { name: "invalid: HSN with a decimal", input: null, opts: { items: "Bolts, 73.5, 1, 10" }, error: "HSN" },
  ],
});
