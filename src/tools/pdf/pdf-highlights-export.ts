import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-highlights-export",
  name: "PDF Highlights Export",
  keywords: [
    "export pdf highlights",
    "pdf annotations to text",
    "kindle style highlights pdf",
    "pdf notes export",
    "copy highlighted text",
  ],
  about:
    "Collect what you highlighted, underlined and noted in a PDF, page by page, as Markdown you can paste into notes.",
  out: "text",
  op: () => ({ op: "highlights" }),
  checks: [
    "the fixture's highlight reads 'quick brown fox' with its note (engine golden exports_find_what_is_in_the_pages)",
    "edge: marks come out top to bottom on each page",
    "invalid: a PDF with no highlights says so",
  ],
});
