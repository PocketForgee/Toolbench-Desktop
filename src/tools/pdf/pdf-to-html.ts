import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-to-html",
  name: "PDF to HTML",
  keywords: ["pdf to html", "pdf to web page", "convert pdf to html", "pdf as website", "pdf to accessible html"],
  about:
    "Turn a PDF into a simple web page that reflows on phones, with headings, lists and tables. Pictures are left out, and each page gets its own section.",
  out: "file[]",
  op: () => ({ op: "html" }),
  checks: [
    "headings, lists and tables become h1, ul and table (engine test blocks_read_headings_lists_tables_and_paragraphs)",
    "edge: every text fixture keeps its words (engine golden)",
    "invalid: a scan says it has no text",
  ],
});
