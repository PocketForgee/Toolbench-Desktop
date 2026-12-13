// PDF file tools as data: each names the engine op its options make (crates/engine/src/pdf.rs, job "pdf").
// The pages, text and passwords are tested in Rust over fixtures/pdf (`cargo test -p engine pdf`).
import { runJob } from "../../core/jobs";
import {
  ToolError,
  type Category,
  type FileJob,
  type FileResult,
  type FileSpec,
  type IO,
  type OptionField,
  type ToolDef,
} from "../../core/types";

export const PDF_SPEC: FileSpec = {
  accept: ["application/pdf"],
  exts: ["pdf"],
  reject: "Not a PDF.",
  noun: ["PDF", "PDFs"],
  verb: ["Working on", "Done"],
  hint: "PDF files. Pick as many as you like.",
  hand: "done on this phone",
};

interface Meta<Opt> {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  options?: { defaults: Opt; fields: OptionField[] };
  /** The engine op for these options; throw ToolError for a missing value. */
  op: (o: Opt) => Record<string, unknown>;
  /** What it takes: PDFs unless given ("file[]" for documents made into PDFs). */
  in?: IO;
  /** What it gives: PDFs by default, one PDF when `file.many`, or a report ("text"). */
  out?: IO;
  file?: Partial<FileSpec>;
  /** "PDF" unless given. */
  category?: Category;
  /** What the engine tests check, for the catalog's examples. */
  checks: [string, string, string];
}

export function pdfTool<Opt extends object = Record<string, never>>(m: Meta<Opt>): ToolDef<FileJob, FileResult, Opt> {
  return {
    id: m.id,
    name: m.name,
    category: m.category ?? "PDF",
    template: "file",
    keywords: m.keywords,
    io: { in: m.in ?? "pdf[]", out: m.out ?? (m.file?.many ? "pdf" : "pdf[]") },
    platforms: ["windows", "android"],
    about: m.about,
    file: { ...PDF_SPEC, ...m.file },
    options: m.options as ToolDef<FileJob, FileResult, Opt>["options"],
    run: (input, opts, ctx) => runJob("pdf", input, m.op(opts as Opt), ctx.signal),
    examples: m.checks.map((name) => ({ name, input: { files: [] } })),
  };
}

export const pagesField = (label = "Pages", placeholder = "1-3, 5, 8-"): OptionField => ({
  key: "pages",
  label,
  type: "text",
  placeholder,
  hint: "Page numbers and ranges, like 1-3, 5, 8- (8 to the end). Odd, even and all work too.",
});

export const SIDES_FIELDS: OptionField[] = (["top", "right", "bottom", "left"] as const).map((k) => ({
  key: k,
  label: k[0]!.toUpperCase() + k.slice(1),
  type: "number",
  min: 0,
  max: 200,
  unit: "mm",
}));

export const PAPER_CHOICES: [string, string][] = [
  ["a4", "A4"],
  ["letter", "Letter"],
  ["legal", "Legal"],
  ["a5", "A5"],
  ["a3", "A3"],
];

/** A typed value, or a ToolError naming the field. */
export function need(v: unknown, what: string): string {
  const s = String(v ?? "").trim();
  if (!s) throw new ToolError(`Type ${what}.`);
  return s;
}

export const DPI_FIELD: OptionField = {
  key: "dpi",
  label: "Sharpness",
  type: "chips",
  choices: [
    [72, "Screen (72 dpi)"],
    [150, "Good (150 dpi)"],
    [300, "Print (300 dpi)"],
  ],
};
