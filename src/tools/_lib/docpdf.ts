// One spec, two outputs: the SVG page shown on screen (docSvg) and the same document as a real PDF with
// selectable text, laid out by the engine (crates/engine/src/doc.rs).
import type { PdfBlock, PdfDoc } from "../../core/pdfdoc";
import type { OptionSchema, Example, Region, ToolDef } from "../../core/types";
import { docSvg, type DocSpec } from "./doc";

const SOFT = "#5d5869";
const LINE = "#e2dfd7";

const lines = (ls: string[], first = 10, size = 10): PdfBlock[] =>
  ls.map((l, i) => ({
    type: "text",
    text: l,
    size: i === 0 ? first : size,
    bold: i === 0,
    color: i === 0 ? undefined : SOFT,
    gap: 1,
  }));

/** The engine layout of a business document spec: header, parties, items, totals, words, notes, signatures. */
export function specPdf(s: DocSpec, name: string): PdfDoc {
  const b: PdfBlock[] = [];
  b.push({
    type: "row",
    cols: [1, 1],
    cells: [
      lines(s.from, 16),
      [
        { type: "text", text: s.title, size: 18, bold: true, align: "right", gap: 4 },
        ...s.sub.map((t): PdfBlock => ({ type: "text", text: t, size: 10, color: SOFT, align: "right", gap: 1 })),
      ],
    ],
  });
  b.push({ type: "rule", color: LINE });
  if (s.blocks.length) {
    b.push({
      type: "row",
      cols: s.blocks.map(() => 1),
      gapMm: 6,
      cells: s.blocks.map((k) => [
        { type: "text", text: k.label, size: 9, bold: true, color: SOFT, gap: 3 },
        ...lines(k.lines, 10.5),
      ]),
    });
    b.push({ type: "space", mm: 3 });
  }
  for (const para of s.body ?? []) b.push({ type: "text", text: para, size: 10.5, gap: 8 });
  if (s.head.length) {
    b.push({
      type: "table",
      cols: s.widths.map((w, i) => ({ w, align: s.right[i] ? "right" : "left" })),
      head: s.head,
      rows: s.rows,
      fill: "#f1efe9",
      lines: LINE,
    });
  }
  if (s.totals.length) {
    b.push({
      type: "row",
      cols: [1, 1],
      cells: [
        [],
        [
          {
            type: "table",
            cols: [{ w: 1.3 }, { w: 1, align: "right" }],
            rows: s.totals,
            size: 10,
            lines: LINE,
            boldRows: [s.totals.length - 1],
          },
        ],
      ],
    });
  }
  if (s.words) b.push({ type: "text", text: s.words, size: 10, color: SOFT, gap: 6 });
  for (const n of s.notes ?? []) b.push({ type: "text", text: n, size: 9.5, color: SOFT, gap: 2 });
  if (s.signature?.length) {
    b.push({ type: "space", mm: 14 });
    b.push({
      type: "row",
      cols: s.signature.map(() => 1),
      gapMm: 12,
      cells: s.signature.map((sg) => [
        { type: "rule", color: "#9a96a3" },
        { type: "text", text: sg, size: 9, color: SOFT },
      ]),
    });
  }
  if (s.footer)
    b.push({ type: "space", mm: 6 }, { type: "text", text: s.footer, size: 9, color: SOFT, align: "center" });
  return { name, title: s.title, blocks: b, footer: "Page {page} of {pages}" };
}

/** Several documents as one PDF, each starting on a new page. */
export function joinPdf(docs: PdfDoc[], name: string): PdfDoc {
  return {
    ...docs[0]!,
    name,
    blocks: docs.flatMap((d, i) => (i ? [{ type: "break" } as PdfBlock, ...d.blocks] : d.blocks)),
  };
}

/** A business document generator: the spec is shown as a page and saved as PDF (or PNG/SVG). */
export function docTool<Opt extends Record<string, unknown>>(m: {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  region?: Region;
  options: OptionSchema<Opt>;
  /** File name without extension, from the options (an invoice number). */
  file(o: Opt): string;
  spec(o: Opt): DocSpec;
  examples: Example<null, string, Opt>[];
}): ToolDef<null, string, Opt> {
  return {
    id: m.id,
    name: m.name,
    category: "Business",
    template: "generator",
    keywords: m.keywords,
    io: { in: "none", out: "text" },
    platforms: ["windows", "android"],
    ...(m.region ? { region: m.region } : {}),
    about: m.about,
    options: m.options,
    image: { name: m.id, scale: 2 },
    run: async (_, o) => docSvg(m.spec(o)),
    pdf: (_, o) => [specPdf(m.spec(o), safeName(m.file(o)) || m.id)],
    examples: m.examples,
  };
}

export const safeName = (s: string) =>
  [...s]
    .map((c) => (c < " " ? "-" : c))
    .join("")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

/** A sheet of equal labels: page, grid and the gaps, all in millimetres (the maker's numbers). */
export type Sheet = {
  page: "a4" | "letter";
  cols: number;
  rows: number;
  w: number;
  h: number;
  top: number;
  left: number;
  hgap: number;
  vgap: number;
};
export const PAGE_MM = { a4: [210, 297], letter: [215.9, 279.4] } as const;

/** Labels laid on sheets in reading order; one page per full sheet. */
export function sheetPdf(cells: PdfBlock[][], s: Sheet, name: string, border = ""): PdfDoc {
  const [pw] = PAGE_MM[s.page];
  const per = s.cols * s.rows;
  const blocks: PdfBlock[] = [];
  const right = Math.max(0.01, pw - s.left - s.cols * s.w - (s.cols - 1) * s.hgap);
  const widths = [
    Math.max(0.01, s.left),
    ...Array.from({ length: s.cols }, (_, i) => (i ? [s.hgap || 0.01, s.w] : [s.w])).flat(),
    right,
  ];
  for (let p = 0; p * per < cells.length; p++) {
    if (p) blocks.push({ type: "break" });
    if (s.top > 0) blocks.push({ type: "space", mm: s.top });
    for (let r = 0; r < s.rows; r++) {
      const at = p * per + r * s.cols;
      if (at >= cells.length) break;
      if (r && s.vgap > 0) blocks.push({ type: "space", mm: s.vgap });
      const row: PdfBlock[][] = [[]];
      for (let c = 0; c < s.cols; c++) {
        if (c) row.push([]);
        const content = cells[at + c];
        row.push(
          content
            ? [{ type: "row", cols: [1], cells: [content], heightMm: s.h, padMm: Math.min(3, s.h / 8), border }]
            : [],
        );
      }
      row.push([]);
      blocks.push({ type: "row", cols: widths, cells: row, heightMm: s.h });
    }
  }
  return { name, page: s.page, marginMm: 0, blocks };
}

/** The first sheet drawn small for the screen: label outlines with their first lines of text. */
export function sheetSvg(texts: string[][], s: Sheet) {
  const [pw, ph] = PAGE_MM[s.page];
  const k = 3;
  const e = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const out: string[] = [];
  for (let i = 0; i < Math.min(texts.length, s.cols * s.rows); i++) {
    const c = i % s.cols;
    const r = Math.floor(i / s.cols);
    const x = (s.left + c * (s.w + s.hgap)) * k;
    const y = (s.top + r * (s.h + s.vgap)) * k;
    out.push(`<rect x="${x}" y="${y}" width="${s.w * k}" height="${s.h * k}" rx="4" fill="#fff" stroke="#c9c5bc"/>`);
    const size = Math.min(14, (s.h * k - 12) / Math.max(3, texts[i]!.length) / 1.3);
    texts[i]!.slice(0, 6).forEach((t, j) =>
      out.push(
        `<text x="${x + 8}" y="${y + 8 + size * (j + 1) * 1.25}" font-size="${size.toFixed(1)}" font-weight="${j ? 400 : 700}" fill="#2B2838">${e(t.length > 40 ? t.slice(0, 39) + "…" : t)}</text>`,
      ),
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pw * k}" height="${ph * k}" viewBox="0 0 ${pw * k} ${ph * k}" font-family="Inter, Segoe UI, Roboto, sans-serif"><rect width="${pw * k}" height="${ph * k}" fill="#F4F2EE"/>${out.join("")}</svg>`;
}
