import { pdfTool } from "../_lib/pdftool";

type Opt = { per: number; size: string; border: boolean };

export default pdfTool<Opt>({
  id: "n-up-pdf-pages-per-sheet",
  name: "N-up PDF (Pages per Sheet)",
  keywords: ["n-up pdf", "multiple pages per sheet", "2 pages per page pdf", "4 up pdf", "print handouts pdf"],
  about:
    "Put 2, 4, 6, 9 or 16 pages on each sheet to save paper or make handouts. Sheets turn sideways when that shows the pages larger.",
  options: {
    defaults: { per: 4, size: "a4", border: false },
    fields: [
      {
        key: "per",
        label: "Pages a sheet",
        type: "chips",
        choices: [
          [2, "2"],
          [4, "4"],
          [6, "6"],
          [9, "9"],
          [16, "16"],
        ],
      },
      {
        key: "size",
        label: "Sheet",
        type: "chips",
        choices: [
          ["a4", "A4"],
          ["letter", "Letter"],
          ["a3", "A3"],
          ["same", "Same as the pages"],
        ],
      },
      { key: "border", label: "Line round each page", type: "toggle" },
    ],
  },
  op: (o) => ({ op: "nup", per: o.per, size: o.size, border: o.border }),
  checks: [
    "five pages 4-up make two sheets: 1\u20134, then 5 (engine test nup_and_booklet_draw_the_pages)",
    "edge: turned and mixed-size pages each fit their cell (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
