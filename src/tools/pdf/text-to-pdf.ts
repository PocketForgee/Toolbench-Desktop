import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { page: string; landscape: boolean; size: number; margin: number };

export default pdfTool<Opt>({
  id: "text-to-pdf",
  name: "Text to PDF",
  keywords: ["text to pdf", "txt to pdf", "convert notepad file to pdf", "plain text to pdf", "save text as pdf"],
  about:
    "Turn plain text files into tidy PDFs, with the line breaks and paragraphs as they were. Pick the paper, text size and margins.",
  in: "file[]",
  file: {
    accept: ["text/plain"],
    exts: ["txt", "text", "log", "csv", "tsv", "json", "xml", "yaml", "yml", "ini"],
    reject: "Not a text file.",
    noun: ["text file", "text files"],
    hint: "Text files (.txt, .log, .csv…).",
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
  op: (o) => ({ op: "toPdf", from: "txt", page: o.page, landscape: o.landscape, size: o.size, margin: o.margin }),
  checks: [
    "a letter with caf\u00e9 in it reads back word for word (engine golden documents_become_pdfs)",
    "edge: a file saved as UTF-16 or Windows-1252 reads right too",
    "invalid: a binary file says it isn't text",
  ],
});
