import { ToolError, type ToolDef } from "../../core/types";
import type { PdfBlock } from "../../core/pdfdoc";
import { safeName, sheetPdf, sheetSvg, type Sheet } from "../_lib/docpdf";

type Opt = { labels: string; sheet: string; repeat: boolean; size: number; border: boolean };

// Common sheets, with the makers' published sizes in mm.
export const SHEETS: Record<string, [string, Sheet]> = {
  "a4-21": [
    "A4, 21 a sheet (63.5 × 38.1 mm, L7160)",
    { page: "a4", cols: 3, rows: 7, w: 63.5, h: 38.1, top: 15.15, left: 7.21, hgap: 2.54, vgap: 0 },
  ],
  "a4-14": [
    "A4, 14 a sheet (99.1 × 38.1 mm, L7163)",
    { page: "a4", cols: 2, rows: 7, w: 99.1, h: 38.1, top: 15.15, left: 4.65, hgap: 2.54, vgap: 0 },
  ],
  "a4-24": [
    "A4, 24 a sheet (70 × 37 mm)",
    { page: "a4", cols: 3, rows: 8, w: 70, h: 37, top: 0.5, left: 0, hgap: 0, vgap: 0 },
  ],
  "a4-65": [
    "A4, 65 a sheet (38.1 × 21.2 mm, L7651)",
    { page: "a4", cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.7, hgap: 2.5, vgap: 0 },
  ],
  "letter-30": [
    "Letter, 30 a sheet (2⅝ × 1 in, 5160)",
    { page: "letter", cols: 3, rows: 10, w: 66.675, h: 25.4, top: 12.7, left: 4.7625, hgap: 3.175, vgap: 0 },
  ],
};

function labels(o: Opt): { sheet: Sheet; list: string[][] } {
  const sheet = Object.hasOwn(SHEETS, String(o.sheet)) ? SHEETS[String(o.sheet)]![1] : SHEETS["a4-21"]![1];
  const blocks = String(o.labels ?? "")
    .split(/\n\s*\n/)
    .map((b) =>
      b
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((b) => b.length);
  if (!blocks.length) throw new ToolError("Write the labels, with a blank line between them.");
  if (blocks.length > 2000) throw new ToolError("Up to 2,000 labels at a time.");
  const per = sheet.cols * sheet.rows;
  const list = o.repeat ? Array.from({ length: per }, () => blocks[0]!) : blocks;
  return { sheet, list };
}

const def: ToolDef<null, string, Opt> = {
  id: "label-sheet-maker",
  name: "Label Sheet Maker",
  category: "Business",
  template: "generator",
  keywords: ["label sheet", "address labels", "avery labels", "print labels a4", "sticker sheet"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Address or product labels laid out on standard sticker sheets (A4 21, 14, 24 or 65 a sheet, or US Letter 30). Write one label per block, or fill a whole sheet with one. Save a PDF and print it at 100% (no fit to page).",
  options: {
    defaults: {
      labels: "Rao Traders\n4 Park Street\nKolkata 700016\n\nNeha Joshi\nFlat 402, Sun Towers\nAhmedabad 380015",
      sheet: "a4-21",
      repeat: false,
      size: 10,
      border: false,
    },
    fields: [
      { key: "labels", label: "Labels, a blank line between each", type: "text", multiline: true },
      {
        key: "sheet",
        label: "Sheet",
        type: "select",
        choices: Object.entries(SHEETS).map(([k, [l]]) => [k, l] as [string, string]),
      },
      { key: "repeat", label: "Fill the sheet with the first label", type: "toggle" },
      { key: "size", label: "Text size", type: "number", min: 5, max: 24, step: 0.5, unit: "pt" },
      { key: "border", label: "Draw cut lines", type: "toggle" },
    ],
  },
  image: { name: "label-sheet", scale: 1 },
  run: async (_, o) => {
    const { sheet, list } = labels(o);
    return sheetSvg(list, sheet);
  },
  pdf: (_, o) => {
    const { sheet, list } = labels(o);
    const size = Math.min(24, Math.max(5, Number(o.size) || 10));
    const cells = list.map((ls): PdfBlock[] =>
      ls.map((t, i) => ({ type: "text", text: t, size, bold: i === 0, gap: 0 })),
    );
    return [sheetPdf(cells, sheet, safeName(`Labels ${o.sheet}`), o.border ? "#bbbbbb" : "")];
  },
  examples: [
    {
      name: "two address labels",
      input: null,
      expect: (s) => s.includes("Rao Traders") && s.includes("Neha Joshi") && (s.match(/<rect x/g) ?? []).length === 2,
    },
    {
      name: "fill a sheet of 21",
      input: null,
      opts: { repeat: true },
      expect: (s) => (s.match(/<rect x/g) ?? []).length === 21,
    },
    {
      name: "edge: 65 a sheet",
      input: null,
      opts: { sheet: "a4-65", repeat: true },
      expect: (s) => (s.match(/<rect x/g) ?? []).length === 65,
    },
    { name: "invalid: nothing written", input: null, opts: { labels: "  \n " }, error: "blank line" },
  ],
};
export default def;
