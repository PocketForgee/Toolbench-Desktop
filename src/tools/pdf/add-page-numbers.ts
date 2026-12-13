import { pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { style: string; at: string; size: number; start: number; margin: number; pages: string };

export default pdfTool<Opt>({
  id: "add-page-numbers",
  name: "Add Page Numbers",
  keywords: [
    "add page numbers to pdf",
    "number pdf pages",
    "pdf page numbering",
    "page x of y pdf",
    "insert page numbers",
  ],
  about:
    "Number the pages of a PDF, like 3 or Page 3 of 12, in any corner. Choose which pages get a number and what the first one is.",
  options: {
    defaults: { style: "{page}", at: "bc", size: 10, start: 1, margin: 10, pages: "all" },
    fields: [
      {
        key: "style",
        label: "Style",
        type: "select",
        choices: [
          ["{page}", "3"],
          ["Page {page}", "Page 3"],
          ["Page {page} of {pages}", "Page 3 of 12"],
          ["{page} / {pages}", "3 / 12"],
          ["- {page} -", "- 3 -"],
        ],
      },
      {
        key: "at",
        label: "Where",
        type: "select",
        choices: [
          ["tl", "Top left"],
          ["tc", "Top middle"],
          ["tr", "Top right"],
          ["c", "Middle"],
          ["bl", "Bottom left"],
          ["bc", "Bottom middle"],
          ["br", "Bottom right"],
        ],
      },
      { key: "size", label: "Size", type: "number", min: 6, max: 72, unit: "pt" },
      { key: "start", label: "First number", type: "number", min: 0, max: 100000 },
      { key: "margin", label: "From the edge", type: "number", min: 0, max: 100, unit: "mm" },
      pagesField("Pages to number", "all"),
    ],
  },
  op: (o) => ({
    op: "stamp",
    pages: o.pages,
    start: o.start,
    marks: [{ text: o.style, at: o.at, size: o.size, margin: o.margin }],
  }),
  checks: [
    "every page of every fixture reads back Page n of N in order (engine golden marks_land_on_every_page)",
    "edge: numbering pages 3- from 1 puts 1 on page 3",
    "invalid: a page range past the end says the PDF has fewer pages",
  ],
});
