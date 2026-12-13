import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-font-inspector",
  name: "PDF Font Inspector",
  keywords: ["pdf fonts", "fonts used in pdf", "embedded fonts check", "pdf missing fonts", "font list pdf"],
  about:
    "List every font a PDF uses, its kind, whether it's embedded (and subset), and the pages it's on. Fonts that aren't embedded show differently on other computers.",
  out: "text",
  op: () => ({ op: "fonts" }),
  checks: [
    "our own PDFs list Inter, embedded and subset (engine test)",
    "edge: a scanned PDF has no fonts and says so (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
