import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-to-markdown",
  name: "PDF to Markdown",
  keywords: ["pdf to markdown", "pdf to md", "convert pdf for notes", "pdf headings to markdown", "pdf to obsidian"],
  about:
    "Turn a PDF's text into Markdown: big type becomes headings, bullets become lists, and columns become tables. Pictures are left out.",
  out: "text",
  op: () => ({ op: "markdown" }),
  checks: [
    "a heading, a hyphen-split paragraph, a list and a table read back as Markdown (engine test blocks_read_headings_lists_tables_and_paragraphs)",
    "edge: every text fixture keeps its words (engine golden)",
    "invalid: a scan says it has no text",
  ],
});
