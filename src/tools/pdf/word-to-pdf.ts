import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { page: string; landscape: boolean; size: number; margin: number };

export default pdfTool<Opt>({
  id: "word-to-pdf",
  name: "Word to PDF",
  keywords: ["word to pdf", "docx to pdf", "convert word document to pdf", "doc to pdf", "save word as pdf"],
  about:
    "Turn Word documents (.docx) into PDFs: headings, paragraphs, lists, tables and pictures come across, set in the app's own font. The layout is close, not exact: fonts, columns, text boxes and headers aren't kept.",
  in: "file[]",
  file: {
    accept: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    exts: ["docx", "docm", "dotx"],
    reject: "Not a Word (.docx) file.",
    noun: ["Word file", "Word files"],
    hint: "Word files (.docx). Old .doc files need saving as .docx first.",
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
  op: (o) => ({ op: "toPdf", from: "docx", page: o.page, landscape: o.landscape, size: o.size, margin: o.margin }),
  checks: [
    "headings, bullets, 1. 2. numbering, the table and the photo come across (engine golden documents_become_pdfs)",
    "edge: a page break in Word starts a new PDF page",
    "invalid: a file that isn't a .docx says so",
  ],
});
