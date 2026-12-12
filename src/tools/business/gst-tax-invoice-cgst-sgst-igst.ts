import { ToolError, type ToolDef } from "../../core/types";
import { d, sum } from "../_lib/fin";
import { amountWords, docSvg, fmt, linesOf, parseRows } from "../_lib/doc";
import { gstinProblem, STATES } from "../_lib/gst";
import type { Dec } from "../_lib/money";

type Opt = {
  from: string;
  gstin: string;
  to: string;
  buyerGstin: string;
  pos: string;
  no: string;
  date: string;
  items: string;
  round: boolean;
  notes: string;
};

const RATES = [0, 0.1, 0.25, 1.5, 3, 5, 6, 12, 18, 28, 40];

// Taxable value per line = qty × rate; GST per rate slab on the total taxable value at that rate. Supplier's state
// (GSTIN digits 1–2) = place of supply → CGST + SGST at half the rate each; otherwise IGST (IGST Act s.7–8). Total
// rounded to the rupee (CGST Act s.170). Checks: 2 × 1,500 + 5 × 299 = 4,495 at 18% → 809.10 → CGST 404.55 + SGST
// 404.55, total 5,304.10 → 5,304; to Karnataka → IGST 809.10.
const def: ToolDef<null, string, Opt> = {
  id: "gst-tax-invoice-cgst-sgst-igst",
  name: "GST Tax Invoice (CGST/SGST/IGST)",
  category: "Business",
  region: "IN",
  template: "generator",
  image: { name: "gst-invoice", scale: 2 },
  keywords: ["gst invoice", "tax invoice", "cgst sgst igst", "gst bill format", "hsn invoice", "b2b invoice india"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "An Indian GST tax invoice with HSN/SAC codes: CGST and SGST for sales in your own state, IGST across states, chosen from the GSTIN and place of supply; GSTINs are checked and the total is given in words.",
  options: {
    defaults: {
      from: "Acme Tools Pvt Ltd\n12 MG Road, Pune 411001",
      gstin: "27AAPFU0939F1ZV",
      to: "Rao Traders\n4 Park Street, Kolkata 700016",
      buyerGstin: "",
      pos: "27",
      no: "INV-2026-118",
      date: "12 Dec 2026",
      items: "Laptop stand, 8473, 2, 1500, 18\nUSB-C cable, 8544, 5, 299, 18",
      round: true,
      notes: "Bank: HDFC Bank, A/c 50200012345678, IFSC HDFC0000123",
    },
    fields: [
      { key: "from", label: "Supplier: name, then address", type: "text", multiline: true },
      { key: "gstin", label: "Supplier GSTIN", type: "text", placeholder: "27AAPFU0939F1ZV" },
      { key: "to", label: "Buyer: name, then address", type: "text", multiline: true },
      { key: "buyerGstin", label: "Buyer GSTIN (blank for a consumer)", type: "text" },
      { key: "pos", label: "Place of supply", type: "select", choices: STATES.map(([c, n]) => [c, `${n} (${c})`]) },
      { key: "no", label: "Invoice number", type: "text" },
      { key: "date", label: "Invoice date", type: "text" },
      { key: "items", label: "Items: description, HSN/SAC, qty, rate, GST %", type: "text", multiline: true },
      { key: "round", label: "Round the total to the rupee", type: "toggle" },
      { key: "notes", label: "Notes (bank details, terms)", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const gstin = String(o.gstin ?? "")
      .trim()
      .toUpperCase();
    const bad = gstinProblem(gstin);
    if (bad) throw new ToolError(`Supplier GSTIN ${bad}.`);
    const buyer = String(o.buyerGstin ?? "")
      .trim()
      .toUpperCase();
    if (buyer) {
      const b = gstinProblem(buyer);
      if (b) throw new ToolError(`Buyer GSTIN ${b}.`);
    }
    const pos = STATES.find(([c]) => c === o.pos);
    if (!pos) throw new ToolError("Pick the place of supply.");
    const items = parseRows(o.items, "Items", 4, "description, HSN/SAC, qty, rate, GST %").map((r) => ({
      desc: r.text.join(", "),
      hsn: String(r.n[0]),
      qty: r.n[1]!,
      rate: r.n[2]!,
      gst: r.n[3]!,
    }));
    if (!items.length) throw new ToolError("Add at least one item.");
    for (const i of items) {
      if (!/^\d{4,8}$/.test(i.hsn)) throw new ToolError(`HSN/SAC "${i.hsn}" should be 4 to 8 digits.`);
      if (!RATES.includes(i.gst)) throw new ToolError(`GST rate ${i.gst}% isn't a GST slab (${RATES.join(", ")}).`);
      if (i.qty <= 0 || i.rate < 0) throw new ToolError("Quantities must be above 0 and rates can't be negative.");
    }
    const intra = gstin.slice(0, 2) === pos[0];
    const m = fmt("₹");
    const byRate = new Map<number, Dec>();
    const lines = items.map((i) => {
      const v = d(i.qty).mul(i.rate).toDecimalPlaces(2);
      byRate.set(i.gst, (byRate.get(i.gst) ?? d(0)).plus(v));
      return v;
    });
    const taxable = sum(lines);
    const totals: [string, string][] = [["Taxable value", m(taxable)]];
    let tax = d(0);
    for (const [r, v] of [...byRate].sort((a, b) => a[0] - b[0])) {
      if (!r) continue;
      if (intra) {
        const half = v.mul(r).div(200).toDecimalPlaces(2);
        totals.push([`CGST ${r / 2}%`, m(half)], [`SGST ${r / 2}%`, m(half)]);
        tax = tax.plus(half.mul(2));
      } else {
        const full = v.mul(r).div(100).toDecimalPlaces(2);
        totals.push([`IGST ${r}%`, m(full)]);
        tax = tax.plus(full);
      }
    }
    const exact = taxable.plus(tax);
    const total = o.round === false ? exact : exact.toDecimalPlaces(0);
    if (!total.eq(exact))
      totals.push(["Round off", total.minus(exact).gt(0) ? `+${m(total.minus(exact))}` : m(total.minus(exact))]);
    totals.push(["Total", m(total)]);
    return docSvg({
      title: "Tax invoice",
      sub: [
        `No. ${o.no}`,
        `Date: ${o.date}`,
        `Place of supply: ${pos[1]} (${pos[0]})`,
        intra ? "Intra-state: CGST + SGST" : "Inter-state: IGST",
      ],
      from: [...linesOf(o.from, 3), `GSTIN: ${gstin}`],
      blocks: [
        {
          label: "Bill to",
          lines: [...linesOf(o.to, 4), ...(buyer ? [`GSTIN: ${buyer}`] : ["Unregistered (consumer)"])],
        },
      ],
      head: ["#", "Description", "HSN/SAC", "Qty", "Rate", "GST", "Taxable value"],
      widths: [0.05, 0.33, 0.12, 0.08, 0.14, 0.08, 0.2],
      right: [false, false, false, true, true, true, true],
      rows: items.map((i, n) => [String(n + 1), i.desc, i.hsn, String(i.qty), m(i.rate), `${i.gst}%`, m(lines[n]!)]),
      totals,
      words: amountWords(total, "₹"),
      notes: linesOf(o.notes, 4),
      signature: [`For ${linesOf(o.from, 1)[0] ?? ""}, authorised signatory`],
      footer: "Reverse charge: No",
    });
  },
  examples: [
    {
      name: "same state: CGST + SGST",
      input: null,
      expect: (s) =>
        s.includes("₹4,495.00") &&
        s.includes("CGST 9%") &&
        (s.match(/₹404\.55/g) ?? []).length === 2 &&
        s.includes("−₹0.10") &&
        s.includes("₹5,304.00"),
    },
    {
      name: "other state: IGST",
      input: null,
      opts: { pos: "29" },
      expect: (s) => s.includes("IGST 18%") && s.includes("₹809.10") && !s.includes("CGST"),
    },
    {
      name: "edge: no rounding, words",
      input: null,
      opts: { round: false },
      expect: (s) =>
        s.includes("₹5,304.10") && s.includes("Five thousand three hundred four rupees and ten paise only"),
    },
    {
      name: "invalid: wrong GSTIN check character",
      input: null,
      opts: { gstin: "27AAPFU0939F1ZA" },
      error: "check character should be V",
    },
    {
      name: "invalid: not a GST slab",
      input: null,
      opts: { items: "Stand, 8473, 1, 100, 15" },
      error: "isn't a GST slab",
    },
  ],
};
export default def;
