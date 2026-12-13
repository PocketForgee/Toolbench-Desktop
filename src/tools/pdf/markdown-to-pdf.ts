import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { page: string; landscape: boolean; size: number; margin: number };

export default pdfTool<Opt>({
  id: "markdown-to-pdf",
  name: "Markdown to PDF",
  keywords: ["markdown to pdf", "md to pdf", "convert readme to pdf", "markdown export pdf", "md file to pdf"],
  about:
    "Turn Markdown into a clean PDF: headings, lists, tables, quotes and code blocks are set properly. Bold and italic inside a sentence print as plain text, and pictures linked by path are left out.",
  in: "file[]",
  file: {
    accept: ["text/markdown", "text/plain"],
    exts: ["md", "markdown", "mdown", "mkd", "txt"],
    reject: "Not a Markdown file.",
    noun: ["Markdown file", "Markdown files"],
    hint: "Markdown files (.md).",
  },
  options: {
    defaults: { page: "a4", landscape: false, size: 10.5, margin: 18 },
    fields: [
      { key: "page", label: "Paper", type: "select", choices: PAPER_CHOICES },
      { key: "landscape", label: "Landscape", type: "toggle" },
      { key: "size", label: "Text size", type: "number", min: 6, max: 24, step: 0.5, unit: "pt" },
      { key: "margin", label: "Margins", type: "number", min: 0, max: 60, unit: "mm" },
    ],
  },
  op: (o) => ({ op: "toPdf", from: "md", page: o.page, landscape: o.landscape, size: o.size, margin: o.margin }),
  checks: [
    "a heading, a numbered list, a table and a code block all come across (engine golden documents_become_pdfs)",
    "edge: a line ending in two spaces breaks the line",
    "invalid: an empty file says there's nothing to put in a PDF",
  ],
});
