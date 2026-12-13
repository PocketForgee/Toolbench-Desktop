import { SIDES_FIELDS, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { pages: string; top: number; right: number; bottom: number; left: number };

export default pdfTool<Opt>({
  id: "add-margins-to-pdf",
  name: "Add Margins to PDF",
  keywords: [
    "add margins to pdf",
    "pdf binding margin",
    "add white space pdf",
    "pdf border space",
    "room for notes pdf",
  ],
  about:
    "Add white space around the pages without shrinking anything: room for binding, hole punching or notes. Make one side wider for a binding edge.",
  options: {
    defaults: { pages: "all", top: 0, right: 0, bottom: 0, left: 20 },
    fields: [pagesField(), ...SIDES_FIELDS],
  },
  op: (o) => ({ op: "margins", pages: o.pages, top: o.top, right: o.right, bottom: o.bottom, left: o.left }),
  checks: [
    "20 mm on top makes an A4 page 317 mm tall (engine test)",
    "edge: every fixture keeps its text page for page (engine golden)",
    "invalid: a page that doesn't exist says how many there are",
  ],
});
