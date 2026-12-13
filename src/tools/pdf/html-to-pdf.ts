import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { page: string; landscape: boolean; size: number; margin: number };

export default pdfTool<Opt>({
  id: "html-to-pdf",
  name: "HTML to PDF",
  keywords: ["html to pdf", "web page to pdf", "save html as pdf", "convert htm to pdf", "html file to pdf"],
  about:
    "Turn a saved web page (.html) into a PDF of its headings, text, lists, tables and embedded pictures. It reads the page's content, not its styling, so it looks like a clean document rather than the website.",
  in: "file[]",
  file: {
    accept: ["text/html"],
    exts: ["html", "htm", "xhtml"],
    reject: "Not an HTML file.",
    noun: ["web page", "web pages"],
    hint: "Saved web pages (.html).",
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
  op: (o) => ({ op: "toPdf", from: "html", page: o.page, landscape: o.landscape, size: o.size, margin: o.margin }),
  checks: [
    "the title, a list and a price table come across; scripts and styles don't (engine golden documents_become_pdfs)",
    "edge: pictures embedded in the page are kept",
    "invalid: an empty file says there's nothing to put in a PDF",
  ],
});
