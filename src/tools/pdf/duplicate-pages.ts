import { pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { pages: string; times: number };

export default pdfTool<Opt>({
  id: "duplicate-pages",
  name: "Duplicate Pages",
  keywords: ["duplicate pdf page", "copy page in pdf", "repeat page pdf", "page copies", "clone pdf page"],
  about:
    "Repeat pages you name, each copy right after the page. Handy for forms you print twice, or a cover for every section.",
  options: {
    defaults: { pages: "1", times: 1 },
    fields: [
      pagesField("Pages to copy", "1, 3"),
      { key: "times", label: "Copies of each", type: "number", min: 1, max: 50 },
    ],
  },
  op: (o) => ({ op: "duplicate", pages: o.pages, times: o.times }),
  checks: [
    "page 2 twice more gives 1, 2, 2, 2, 3, 4, 5 (engine test)",
    "edge: copies share the drawing, so the file barely grows; links stay on the original",
    "invalid: a page that doesn't exist says how many there are",
  ],
});
