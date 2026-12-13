import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { size: string; orient: string };

export default pdfTool<Opt>({
  id: "resize-pdf-pages",
  name: "Resize PDF Pages",
  keywords: ["resize pdf", "change pdf page size", "letter to a4 pdf", "scale pdf to a4", "pdf paper size"],
  about:
    "Put every page on one paper size, like A4 or Letter. Each page is scaled to fit and centred, so nothing is cut off; mixed sizes come out even. Text stays selectable.",
  options: {
    defaults: { size: "a4", orient: "auto" },
    fields: [
      { key: "size", label: "Paper", type: "chips", choices: PAPER_CHOICES },
      {
        key: "orient",
        label: "Way round",
        type: "segmented",
        choices: [
          ["auto", "As each page"],
          ["portrait", "Upright"],
          ["landscape", "Sideways"],
        ],
      },
    ],
  },
  op: (o) => ({ op: "resize", size: o.size, orient: o.orient }),
  checks: [
    "A4 onto A5 gives 148 \u00d7 210 mm with the text still there (engine test rotate_crop_margins_resize)",
    "edge: links move with the drawing, so they still sit on their words",
    "invalid: a file that isn't a PDF says so",
  ],
});
