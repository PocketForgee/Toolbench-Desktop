import { pdfTool } from "../_lib/pdftool";

type Opt = { from: number; to: number };

export default pdfTool<Opt>({
  id: "remove-pages-by-range",
  name: "Remove Pages by Range",
  keywords: ["remove page range pdf", "delete pages 10 to 20", "cut range from pdf", "remove pdf section", "trim pdf"],
  about:
    "Remove a run of pages, from one page number to another. Leave the end at 0 to remove everything to the last page.",
  options: {
    defaults: { from: 2, to: 0 },
    fields: [
      { key: "from", label: "From page", type: "number", min: 1, max: 100000 },
      { key: "to", label: "To page (0 = the end)", type: "number", min: 0, max: 100000 },
    ],
  },
  op: (o) => ({ op: "delete", pages: `${o.from}-${o.to > 0 ? o.to : "end"}` }),
  checks: [
    "from 1 to 2 of 5 leaves pages 3 to 5 (engine test)",
    "edge: a range written backwards (5 to 2) removes the same pages",
    "invalid: a page past the end says how many pages there are",
  ],
});
