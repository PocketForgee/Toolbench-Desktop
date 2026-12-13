import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "reverse-pages",
  name: "Reverse Pages",
  keywords: ["reverse pdf pages", "flip page order", "last page first", "backwards pdf", "invert page order"],
  about: "Put the pages in the opposite order, last page first. Fixes scans fed into the scanner the wrong way round.",
  op: () => ({ op: "pages", pages: "reverse", suffix: "-reversed" }),
  checks: [
    "five pages come out 5 to 1 (engine test)",
    "edge: reversed twice, every fixture's text matches page for page (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
