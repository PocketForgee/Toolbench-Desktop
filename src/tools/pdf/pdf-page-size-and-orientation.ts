import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-page-size-and-orientation",
  name: "PDF Page Size & Orientation",
  keywords: ["pdf page size", "is pdf a4 or letter", "pdf orientation", "pdf dimensions mm", "check pdf paper size"],
  about:
    "See each page's paper size (A4, Letter and others by name) in millimetres, and whether it's upright or sideways. Runs of the same size are grouped.",
  out: "text",
  op: () => ({ op: "sizes" }),
  checks: [
    "A4 pages read as A4 portrait, 210 \u00d7 297 mm (engine test)",
    "edge: a turned A4 page reads as landscape, and mixed sizes are counted (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
