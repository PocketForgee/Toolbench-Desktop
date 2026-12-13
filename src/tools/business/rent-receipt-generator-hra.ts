import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { amountWords, docSvg, fmt, linesOf, type DocSpec } from "../_lib/doc";
import { joinPdf, safeName, specPdf } from "../_lib/docpdf";
import { d } from "../_lib/fin";

type Opt = {
  tenant: string;
  landlord: string;
  pan: string;
  address: string;
  rent: number;
  from: string;
  to: string;
  method: string;
  day: number;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Every month from "2026-04" to "2027-03", inclusive (at most 24). */
export function months(from: string, to: string) {
  const p = (s: string, what: string) => {
    const m = /^(\d{4})-(\d{1,2})$/.exec(String(s ?? "").trim());
    if (!m || +m[2]! < 1 || +m[2]! > 12) throw new ToolError(`${what}: write the month as 2026-04.`);
    return +m[1]! * 12 + +m[2]! - 1;
  };
  const a = p(from, "From");
  const b = p(to, "To");
  if (b < a) throw new ToolError("The last month is before the first.");
  if (b - a >= 24) throw new ToolError("Up to 24 months at a time.");
  return Array.from({ length: b - a + 1 }, (_, i) => ({ y: Math.floor((a + i) / 12), m: (a + i) % 12 }));
}

function specs(o: Opt): DocSpec[] {
  const tenant = String(o.tenant ?? "").trim();
  const landlord = String(o.landlord ?? "").trim();
  if (!tenant || !landlord) throw new ToolError("Add the tenant's and the landlord's names.");
  const rent = d(num(o.rent, "Monthly rent", 1, 1e9));
  const pan = String(o.pan ?? "")
    .trim()
    .toUpperCase();
  // Employers need the landlord's PAN when the rent is over ₹1,00,000 a year (CBDT Circular 8/2013).
  if (rent.mul(12).gt(100000) && !pan)
    throw new ToolError("Rent over ₹1,00,000 a year needs the landlord's PAN for HRA. Add it.");
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new ToolError("A PAN looks like ABCDE1234F.");
  const day = Math.round(num(o.day ?? 1, "Paid on day", 1, 28));
  const list = months(o.from, o.to);
  const m = fmt("₹");
  const stamp = o.method === "Cash" && rent.gt(5000);
  return list.map((x, i) => ({
    title: "Rent receipt",
    sub: [`No. ${String(i + 1).padStart(2, "0")}`, `Date: ${day} ${MONTHS[x.m]!.slice(0, 3)} ${x.y}`],
    from: [landlord, ...(pan ? [`PAN ${pan}`] : [])],
    blocks: [
      { label: "Received from", lines: [tenant] },
      { label: "For the property", lines: linesOf(o.address, 4) },
    ],
    body: [
      `Received with thanks from ${tenant} the sum of ${m(rent)} (${amountWords(rent, "₹")}) by ${String(o.method ?? "Cash").toLowerCase()}, as rent for ${MONTHS[x.m]} ${x.y} for the property above.`,
    ],
    head: [],
    widths: [],
    right: [],
    rows: [],
    totals: [["Rent for " + MONTHS[x.m]!.slice(0, 3) + " " + x.y, m(rent)]],
    notes: stamp ? ["Cash over ₹5,000: affix a ₹1 revenue stamp and sign across it."] : [],
    signature: [`${landlord} (landlord)`],
  }));
}

// Check: ₹15,000 a month, Apr 2026 to Mar 2027 = 12 receipts, ₹1,80,000 a year, PAN needed.
const def: ToolDef<null, string, Opt> = {
  id: "rent-receipt-generator-hra",
  name: "Rent Receipt Generator (HRA)",
  category: "Business",
  template: "generator",
  region: "IN",
  keywords: ["rent receipt", "hra rent receipt", "house rent receipt for employer", "rent slip", "hra proof"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Monthly rent receipts to claim HRA: one receipt for each month in the range, with the landlord's PAN (needed over ₹1,00,000 a year) and a reminder about the revenue stamp for cash over ₹5,000. The preview shows the first month; Save PDF writes every month, one per page.",
  options: {
    defaults: {
      tenant: "Rohan Mehta",
      landlord: "Sunita Kulkarni",
      pan: "ABCDE1234F",
      address: "Flat 12, Shanti Apartments\nKothrud, Pune 411038",
      rent: 15000,
      from: "2026-04",
      to: "2027-03",
      method: "Bank transfer",
      day: 5,
    },
    fields: [
      { key: "tenant", label: "Tenant (you)", type: "text" },
      { key: "landlord", label: "Landlord", type: "text" },
      { key: "pan", label: "Landlord's PAN", type: "text", placeholder: "ABCDE1234F" },
      { key: "address", label: "Rented property address", type: "text", multiline: true },
      { key: "rent", label: "Monthly rent", type: "number", min: 1, step: 1, unit: "₹" },
      { key: "from", label: "From month", type: "text", placeholder: "2026-04" },
      { key: "to", label: "To month", type: "text", placeholder: "2027-03" },
      {
        key: "method",
        label: "Paid by",
        type: "segmented",
        choices: [
          ["Bank transfer", "Bank"],
          ["UPI", "UPI"],
          ["Cash", "Cash"],
          ["Cheque", "Cheque"],
        ],
      },
      { key: "day", label: "Paid on day", type: "number", min: 1, max: 28, step: 1 },
    ],
  },
  image: { name: "rent-receipt", scale: 2 },
  run: async (_, o) => docSvg(specs(o)[0]!),
  pdf: (_, o) => {
    const s = specs(o);
    return [
      joinPdf(
        s.map((x) => specPdf(x, "")),
        safeName(`Rent receipts ${o.from} to ${o.to}`),
      ),
    ];
  },
  examples: [
    {
      name: "first of twelve",
      input: null,
      expect: (s) =>
        s.includes("April 2026") &&
        s.includes("₹15,000.00") &&
        s.includes("Fifteen thousand rupees") &&
        s.includes("PAN ABCDE1234F"),
    },
    {
      name: "cash over 5,000 needs a stamp",
      input: null,
      opts: { method: "Cash" },
      expect: (s) => s.includes("revenue stamp"),
    },
    {
      name: "edge: small rent needs no PAN",
      input: null,
      opts: { rent: 8000, pan: "" },
      expect: (s) => s.includes("₹8,000.00") && !s.includes("PAN"),
    },
    { name: "invalid: big rent without PAN", input: null, opts: { pan: "" }, error: "PAN" },
  ],
};
export default def;
