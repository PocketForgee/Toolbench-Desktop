import { pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { pages: string; separate: boolean };

export default pdfTool<Opt>({
  id: "extract-pages",
  name: "Extract Pages",
  keywords: [
    "extract pdf pages",
    "save some pages of pdf",
    "copy pages from pdf",
    "pull pages out",
    "pdf page extractor",
  ],
  about:
    "Take the pages you name out into a new PDF, in the order you write them. Or make one PDF per group: 1-2, 5 gives two files.",
  options: {
    defaults: { pages: "1", separate: false },
    fields: [
      pagesField(),
      {
        key: "separate",
        label: "One file per group",
        type: "toggle",
        hint: "Each comma-separated group becomes its own PDF.",
      },
    ],
  },
  op: (o) =>
    o.separate ? { op: "split", mode: "ranges", ranges: o.pages } : { op: "pages", pages: o.pages, suffix: "-extract" },
  checks: [
    "pages 4, 2 come out in that order with their text (engine test pages_ops_keep_the_right_pages)",
    "edge: the dropped pages' drawings and pictures leave with them, so the file shrinks",
    "invalid: page 9 of a 3-page PDF says there's no page 9",
  ],
});
