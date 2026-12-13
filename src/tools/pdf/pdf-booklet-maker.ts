import { pdfTool } from "../_lib/pdftool";

type Opt = { size: string };

export default pdfTool<Opt>({
  id: "pdf-booklet-maker",
  name: "PDF Booklet Maker",
  keywords: ["pdf booklet", "saddle stitch imposition", "print as booklet", "fold pdf booklet", "zine maker pdf"],
  about:
    "Rearrange pages two to a sheet so a double-sided print folds into a booklet that reads 1, 2, 3\u2026 Print on both sides, flipping on the short edge, then fold and staple. Blank pages fill the end to a multiple of four.",
  options: {
    defaults: { size: "same" },
    fields: [
      {
        key: "size",
        label: "Sheet",
        type: "chips",
        choices: [
          ["same", "Two pages wide"],
          ["a4", "A4"],
          ["letter", "Letter"],
          ["a3", "A3"],
        ],
      },
    ],
  },
  op: (o) => ({ op: "booklet", size: o.size }),
  checks: [
    "five pages make sheets 8|1, 2|7, 6|3, 4|5 with blanks for 6 to 8 (engine test)",
    "edge: every fixture comes out with pages rounded up to a multiple of four (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
