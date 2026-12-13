import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { page: string; landscape: boolean; size: number; margin: number };

export default pdfTool<Opt>({
  id: "epub-to-pdf",
  name: "EPUB to PDF",
  keywords: ["epub to pdf", "ebook to pdf", "convert epub", "print an ebook", "epub converter"],
  about:
    "Turn an EPUB e-book into a PDF to print or read anywhere: each chapter starts a new page, with its pictures. Books locked with DRM can't be opened.",
  in: "file[]",
  file: {
    accept: ["application/epub+zip"],
    exts: ["epub"],
    reject: "Not an EPUB.",
    noun: ["e-book", "e-books"],
    hint: "EPUB e-books.",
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
  op: (o) => ({ op: "toPdf", from: "epub", page: o.page, landscape: o.landscape, size: o.size, margin: o.margin }),
  checks: [
    "both chapters come out in reading order with the picture; a page outside the reading order doesn't (engine golden documents_become_pdfs)",
    "edge: each chapter starts on a new page",
    "invalid: a damaged EPUB says so",
  ],
});
