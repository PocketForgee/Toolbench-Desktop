import { pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { pages: string };

export default pdfTool<Opt>({
  id: "delete-pages",
  name: "Delete Pages",
  keywords: ["delete pdf pages", "remove pages from pdf", "drop blank page pdf", "pdf page remover", "cut pages"],
  about: "Remove the pages you name from a PDF. The rest keep their order, links and form fields.",
  options: { defaults: { pages: "1" }, fields: [pagesField("Pages to delete", "2, 5-7")] },
  op: (o) => ({ op: "delete", pages: o.pages }),
  checks: [
    "deleting 1-2 of 5 leaves pages 3, 4 and 5 with their text (engine test)",
    "edge: every fixture (scanned, forms, CJK, broken xref) loses page 1 and re-opens in two readers (engine golden)",
    "invalid: deleting every page says a PDF needs at least one",
  ],
});
