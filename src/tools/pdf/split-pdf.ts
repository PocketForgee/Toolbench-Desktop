import { pdfTool } from "../_lib/pdftool";

type Opt = { mode: string; ranges: string; every: number };

export default pdfTool<Opt>({
  id: "split-pdf",
  name: "Split PDF",
  keywords: ["split pdf", "separate pdf pages", "cut pdf into parts", "pdf splitter", "break up pdf"],
  about:
    "Cut a PDF into smaller PDFs: by page ranges you write (1-3, 4-10 makes two files), or every few pages. Each part keeps its pages' links and form fields.",
  options: {
    defaults: { mode: "ranges", ranges: "1-3, 4-", every: 1 },
    fields: [
      {
        key: "mode",
        label: "Split",
        type: "segmented",
        choices: [
          ["ranges", "By ranges"],
          ["every", "Every few pages"],
        ],
      },
      {
        key: "ranges",
        label: "Parts",
        type: "text",
        placeholder: "1-3, 4-10, 11-",
        hint: "Each comma makes a new file.",
        when: (o) => o.mode === "ranges",
      },
      { key: "every", label: "Pages in each file", type: "number", min: 1, max: 1000, when: (o) => o.mode === "every" },
    ],
  },
  op: (o) => ({ op: "split", mode: o.mode, ranges: o.ranges, every: o.every }),
  checks: [
    "every 2 pages of 5 makes 1-2, 3-4 and 5, and the parts hold every page's text in order (engine tests)",
    "edge: a page split off a form is still a fillable form (engine golden)",
    "invalid: a range past the last page says how many pages there are (engine test)",
  ],
});
