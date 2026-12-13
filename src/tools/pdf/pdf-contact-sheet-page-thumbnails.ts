import { pdfTool } from "../_lib/pdftool";

type Opt = { cols: number; labels: boolean; as: string };

export default pdfTool<Opt>({
  id: "pdf-contact-sheet-page-thumbnails",
  name: "PDF Contact Sheet (page thumbnails)",
  keywords: ["pdf contact sheet", "pdf thumbnails", "page overview pdf", "all pages on one sheet", "pdf proof sheet"],
  about:
    "See a whole PDF at a glance: every page small and numbered on A4 sheets. Save the sheets as pictures to share, or as a PDF to print.",
  out: "file[]",
  options: {
    defaults: { cols: 4, labels: true, as: "jpg" },
    fields: [
      {
        key: "cols",
        label: "Pages across",
        type: "chips",
        choices: [
          [3, "3"],
          [4, "4"],
          [5, "5"],
          [6, "6"],
        ],
      },
      { key: "labels", label: "Page numbers", type: "toggle" },
      {
        key: "as",
        label: "Save as",
        type: "segmented",
        choices: [
          ["jpg", "Pictures"],
          ["pdf", "PDF"],
        ],
      },
    ],
  },
  op: (o) => ({ op: "sheet", cols: o.cols, labels: o.labels, pdf: o.as === "pdf" }),
  checks: [
    "500 pages fit 25 sheets of 20 (engine golden exports_find_what_is_in_the_pages)",
    "edge: turned and mixed-size pages each fit their box",
    "invalid: a file that isn't a PDF says so",
  ],
});
