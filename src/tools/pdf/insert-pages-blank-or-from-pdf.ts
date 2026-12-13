import { pdfTool } from "../_lib/pdftool";

type Opt = { after: number; blank: number };

export default pdfTool<Opt>({
  id: "insert-pages-blank-or-from-pdf",
  name: "Insert Pages (blank or from PDF)",
  keywords: [
    "insert page into pdf",
    "add blank page pdf",
    "insert pdf into pdf",
    "add pages to pdf",
    "pdf page insert",
  ],
  about: "Add blank pages after any page, sized like that page. Or pick a second PDF and its pages go in at that spot.",
  file: { many: true, ordered: true, hint: "Pick the PDF. To put in another PDF's pages, pick that one second." },
  options: {
    defaults: { after: 1, blank: 1 },
    fields: [
      { key: "after", label: "After page (0 = at the start)", type: "number", min: 0, max: 100000 },
      { key: "blank", label: "Blank pages (with one PDF)", type: "number", min: 0, max: 500 },
    ],
  },
  op: (o) => ({ op: "insert", after: o.after, blank: o.blank }),
  checks: [
    "two blanks after page 1 give Page 1, blank, blank, Page 2 (engine test insert_blank_and_from_another_pdf)",
    "edge: a second PDF at the start puts its pages first",
    "invalid: no blank pages and no second PDF asks for one or the other",
  ],
});
