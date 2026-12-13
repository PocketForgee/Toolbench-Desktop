import { ToolError, type ToolDef } from "../../core/types";
import type { PdfBlock, PdfDoc } from "../../core/pdfdoc";
import { parseCsv } from "../_lib/csv";
import { esc } from "../_lib/doc";
import { joinPdf, safeName } from "../_lib/docpdf";

type Opt = {
  csv: string;
  title: string;
  lead: string;
  body: string;
  date: string;
  signers: string;
  color: string;
  output: string;
};

type Cert = { name: string; title: string; lead: string; body: string; date: string; signers: string[] };

/** One certificate per CSV row; {column} in the text is that row's value. */
export function certs(o: Opt): Cert[] {
  const rows = parseCsv(String(o.csv ?? "").trim());
  if (rows.length < 2) throw new ToolError("Paste a CSV with a header row (name, …) and one row per person.");
  const head = rows[0]!.map((h) => h.trim().toLowerCase());
  const ni = head.indexOf("name");
  if (ni < 0) throw new ToolError('The CSV needs a column called "name".');
  if (rows.length > 1001) throw new ToolError("Up to 1,000 people at a time.");
  const fill = (t: string, r: string[]) =>
    t.replace(/\{([^{}]+)\}/g, (all, k: string) => {
      const i = head.indexOf(k.trim().toLowerCase());
      if (i < 0) throw new ToolError(`There's no "${k.trim()}" column for ${all}.`);
      return (r[i] ?? "").trim();
    });
  return rows
    .slice(1)
    .filter((r) => (r[ni] ?? "").trim())
    .map((r) => ({
      name: r[ni]!.trim(),
      title: fill(String(o.title ?? ""), r),
      lead: fill(String(o.lead ?? ""), r),
      body: fill(String(o.body ?? ""), r),
      date: fill(String(o.date ?? ""), r),
      signers: String(o.signers ?? "")
        .split("\n")
        .map((s) => fill(s.trim(), r))
        .filter(Boolean)
        .slice(0, 3),
    }));
}

function pdfOf(c: Cert, color: string): PdfDoc {
  const center = (text: string, size: number, bold = false, gap = 6, tint?: string): PdfBlock => ({
    type: "text",
    text,
    size,
    bold,
    align: "center",
    gap,
    color: tint,
  });
  const blocks: PdfBlock[] = [
    { type: "space", mm: 16 },
    center(c.title, 30, true, 14, color),
    center(c.lead, 13, false, 10, "#5d5869"),
    center(c.name, 34, true, 12),
    center(c.body, 13, false, 6),
    { type: "space", mm: 18 },
    {
      type: "row",
      cols: [1, ...c.signers.map(() => 1)],
      gapMm: 18,
      cells: [
        [
          { type: "text", text: c.date, size: 11, align: "center", gap: 2 },
          { type: "rule", color: "#9a96a3" },
          { type: "text", text: "Date", size: 9, align: "center", color: "#5d5869" },
        ],
        ...c.signers.map((s): PdfBlock[] => [
          { type: "space", mm: 6 },
          { type: "rule", color: "#9a96a3" },
          { type: "text", text: s, size: 9, align: "center", color: "#5d5869" },
        ]),
      ],
    },
  ];
  return {
    name: safeName(`Certificate ${c.name}`),
    page: "a4",
    landscape: true,
    marginMm: 22,
    border: color,
    title: `${c.title}: ${c.name}`,
    blocks,
  };
}

const hex = (v: unknown) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : "#2b4c7e");

// A landscape A4 certificate per row; the preview is the first person's.
const def: ToolDef<null, string, Opt> = {
  id: "certificate-bulk-generator-csv",
  name: "Certificate Bulk Generator (CSV)",
  category: "Business",
  template: "generator",
  keywords: [
    "bulk certificates",
    "certificate from csv",
    "participation certificate",
    "mail merge certificates",
    "certificate maker",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Certificates for a whole list at once: paste a CSV with a name column (plus any others, like course or grade), write the text with {column} where each person's value goes, and save one PDF per person or one PDF with a page each.",
  options: {
    defaults: {
      csv: "name,course,grade\nAsha Verma,Python Basics,A\nKabir Singh,Python Basics,B+",
      title: "Certificate of Completion",
      lead: "This certifies that",
      body: "has completed {course} with grade {grade}.",
      date: "12 December 2026",
      signers: "R. Iyer, Course Lead\nM. Das, Director",
      color: "#2b4c7e",
      output: "one",
    },
    fields: [
      { key: "csv", label: "People (CSV with a header row)", type: "text", multiline: true },
      { key: "title", label: "Title", type: "text" },
      { key: "lead", label: "Line above the name", type: "text" },
      { key: "body", label: "Line below the name ({column} is filled in)", type: "text", multiline: true },
      { key: "date", label: "Date", type: "text" },
      { key: "signers", label: "Signatures, one per line (up to 3)", type: "text", multiline: true },
      { key: "color", label: "Frame and title colour", type: "color" },
      {
        key: "output",
        label: "Save as",
        type: "segmented",
        choices: [
          ["one", "One PDF"],
          ["each", "A PDF each"],
        ],
      },
    ],
  },
  image: { name: "certificate", scale: 1 },
  async run(_, o) {
    const list = certs(o);
    if (!list.length) throw new ToolError("No rows have a name.");
    const c = list[0]!;
    const col = hex(o.color);
    const t = (y: number, s: string, size: number, w = 400, fill = "#2B2838") =>
      `<text x="561" y="${y}" text-anchor="middle" font-size="${size}" font-weight="${w}" fill="${fill}">${esc(s)}</text>`;
    const sig = c.signers.map((s, i) => {
      const x = 561 + (i - (c.signers.length - 1) / 2) * 260 + 140;
      return `<line x1="${x - 100}" y1="640" x2="${x + 100}" y2="640" stroke="#9a96a3"/><text x="${x}" y="662" text-anchor="middle" font-size="13" fill="#5D5869">${esc(s)}</text>`;
    });
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="1122" height="794" viewBox="0 0 1122 794" font-family="Inter, Segoe UI, Roboto, sans-serif">`,
      `<rect width="1122" height="794" fill="#fff"/><rect x="31" y="31" width="1060" height="732" fill="none" stroke="${col}" stroke-width="3"/><rect x="39" y="39" width="1044" height="716" fill="none" stroke="${col}"/>`,
      t(210, c.title, 40, 700, col),
      t(280, c.lead, 18, 400, "#5D5869"),
      t(360, c.name, 46, 700),
      t(420, c.body, 18),
      `<text x="${561 - 130 * c.signers.length}" y="630" text-anchor="middle" font-size="15" fill="#2B2838">${esc(c.date)}</text>`,
      ...sig,
      list.length > 1
        ? `<text x="561" y="740" text-anchor="middle" font-size="13" fill="#5D5869">1 of ${list.length}</text>`
        : "",
      `</svg>`,
    ].join("");
  },
  pdf: (_, o) => {
    const list = certs(o).map((c) => pdfOf(c, hex(o.color)));
    return o.output === "each" ? list : [joinPdf(list, safeName(`Certificates ${o.title}`))];
  },
  examples: [
    {
      name: "first of two",
      input: null,
      expect: (s) =>
        s.includes("Asha Verma") && s.includes("has completed Python Basics with grade A.") && s.includes("1 of 2"),
    },
    {
      name: "one person",
      input: null,
      opts: { csv: "name\nLeo", body: "for taking part." },
      expect: (s) => s.includes("Leo") && !s.includes("1 of"),
    },
    {
      name: "edge: escapes names",
      input: null,
      opts: { csv: "name\nA <B>", body: "x" },
      expect: (s) => s.includes("A &lt;B&gt;"),
    },
    { name: "invalid: unknown column", input: null, opts: { body: "has done {cours}" }, error: "cours" },
  ],
};
export default def;
