import { pdfTool } from "../_lib/pdftool";

type Opt = { marks: boolean };

export default pdfTool<Opt>({
  id: "pdf-to-text",
  name: "PDF to Text",
  keywords: ["pdf to text", "copy text from pdf", "extract text pdf", "pdf to txt", "get words out of pdf"],
  about:
    "Get all the text out of a PDF, ready to copy or save as a .txt file. Scanned pages are pictures and have no text to give.",
  out: "text",
  options: { defaults: { marks: false }, fields: [{ key: "marks", label: "Mark where pages start", type: "toggle" }] },
  op: (o) => ({ op: "text", marks: o.marks }),
  checks: [
    "every text fixture gives back its first page's words (engine golden exports_read_every_fixture)",
    "edge: CJK and Arabic text come out as written",
    "invalid: a scan says it has no text",
  ],
});
