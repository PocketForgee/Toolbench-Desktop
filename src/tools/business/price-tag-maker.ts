import { ToolError, type ToolDef } from "../../core/types";
import type { PdfBlock } from "../../core/pdfdoc";
import { CUR_FIELD, cur, fmt, parseRows } from "../_lib/doc";
import { safeName, sheetPdf, sheetSvg, type Sheet } from "../_lib/docpdf";

type Opt = { items: string; size: string; cur: string; unit: string; border: boolean };

const SIZES: Record<string, [string, Sheet]> = {
  small: [
    "Small, 40 a sheet (50 × 28 mm)",
    { page: "a4", cols: 4, rows: 10, w: 50, h: 28, top: 8.5, left: 5, hgap: 0, vgap: 0 },
  ],
  medium: [
    "Medium, 24 a sheet (70 × 37 mm)",
    { page: "a4", cols: 3, rows: 8, w: 70, h: 37, top: 0.5, left: 0, hgap: 0, vgap: 0 },
  ],
  large: [
    "Large, 10 a sheet (100 × 55 mm)",
    { page: "a4", cols: 2, rows: 5, w: 100, h: 55, top: 11, left: 5, hgap: 0, vgap: 0 },
  ],
};

/** Each line "name, price" or "name, old price, price" becomes the lines of one tag. */
function tags(o: Opt) {
  const m = fmt(cur(o.cur));
  const unit = String(o.unit ?? "").trim();
  const out: { name: string; price: string; was: string }[] = [];
  for (const raw of String(o.items ?? "").split("\n")) {
    if (!raw.trim()) continue;
    const two = /,\s*[−-]?\d+(?:\.\d+)?\s*,\s*[−-]?\d+(?:\.\d+)?\s*$/.test(raw);
    const [r] = parseRows(raw, "Items", two ? 2 : 1, "name, price or name, old price, price");
    const price = r!.n[two ? 1 : 0]!;
    if (r!.n.some((x) => x < 0)) throw new ToolError("Prices can't be negative.");
    out.push({
      name: r!.text.join(", "),
      price: m(price) + (unit ? ` ${unit}` : ""),
      was: two ? `was ${m(r!.n[0]!)}` : "",
    });
  }
  if (!out.length) throw new ToolError("Add at least one item: name, price.");
  if (out.length > 1000) throw new ToolError("Up to 1,000 tags at a time.");
  return out;
}

const sheetOf = (o: Opt) => (Object.hasOwn(SIZES, String(o.size)) ? SIZES[String(o.size)]![1] : SIZES.medium![1]);

// Check: "Basmati rice 5 kg, 650, 599" → ₹599.00 with "was ₹650.00".
const def: ToolDef<null, string, Opt> = {
  id: "price-tag-maker",
  name: "Price Tag Maker",
  category: "Business",
  template: "generator",
  keywords: ["price tag", "price labels", "shelf labels", "sale price tags", "printable price tags"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Printable price tags for shelves and stalls: the item name, a big price, an optional old price for sales and a unit like per kg, laid out on an A4 sheet in three sizes. Save a PDF and print at 100%.",
  options: {
    defaults: {
      items: "Basmati rice 5 kg, 650, 599\nToor dal 1 kg, 165\nGhee 500 ml, 340",
      size: "medium",
      cur: "₹",
      unit: "",
      border: true,
    },
    fields: [
      { key: "items", label: "Items: name, price or name, old price, price", type: "text", multiline: true },
      {
        key: "size",
        label: "Tag size",
        type: "segmented",
        choices: Object.entries(SIZES).map(([k, [l]]) => [k, l.split(",")[0]!] as [string, string]),
      },
      CUR_FIELD,
      { key: "unit", label: "After the price (optional)", type: "text", placeholder: "per kg" },
      { key: "border", label: "Draw cut lines", type: "toggle" },
    ],
  },
  image: { name: "price-tags", scale: 1 },
  run: async (_, o) =>
    sheetSvg(
      tags(o).map((t) => [t.name, t.price, ...(t.was ? [t.was] : [])]),
      sheetOf(o),
    ),
  pdf: (_, o) => {
    const s = sheetOf(o);
    const big = Math.min(30, s.h * 0.62);
    const cells = tags(o).map((t): PdfBlock[] => [
      { type: "text", text: t.name, size: big * 0.42, bold: true, gap: 1 },
      { type: "text", text: t.price, size: big, bold: true, gap: 0 },
      ...(t.was ? [{ type: "text", text: t.was, size: big * 0.36, color: "#8a8592", gap: 0 } as PdfBlock] : []),
    ]);
    return [sheetPdf(cells, s, safeName("Price tags"), o.border ? "#bbbbbb" : "")];
  },
  examples: [
    {
      name: "a sale price",
      input: null,
      expect: (s) => s.includes("₹599.00") && s.includes("was ₹650.00") && s.includes("Toor dal 1 kg"),
    },
    {
      name: "per kg",
      input: null,
      opts: { items: "Apples, 180", unit: "per kg" },
      expect: (s) => s.includes("₹180.00 per kg"),
    },
    {
      name: "edge: large tags",
      input: null,
      opts: { size: "large" },
      expect: (s) => (s.match(/<rect x/g) ?? []).length === 3,
    },
    { name: "invalid: no price", input: null, opts: { items: "Apples" }, error: "name, price" },
  ],
};
export default def;
