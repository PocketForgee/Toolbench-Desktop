import { imageTool } from "../_lib/imagetool";

type Opt = { page: string; orient: string; margin: number; maxSide: number; quality: number };

const def = imageTool<Opt>({
  id: "images-to-pdf",
  name: "Images to PDF",
  keywords: ["images to pdf", "jpg to pdf", "photos to one pdf", "combine pictures into pdf"],
  about:
    "Put photos, scans or screenshots into one PDF, a page each, in the order you picked them. Choose A4, Letter or the photo's own shape, and each page turns to suit its photo. Shrinking to 2000 px keeps the PDF small enough to email.",
  suffix: "",
  file: { many: true, hint: "Pick the photos in the order you want the pages." },
  options: {
    defaults: { page: "a4", orient: "auto", margin: 10, maxSide: 2000, quality: 82 },
    fields: [
      {
        key: "page",
        label: "Page",
        type: "chips",
        choices: [
          ["a4", "A4"],
          ["letter", "Letter"],
          ["legal", "Legal"],
          ["a5", "A5"],
          ["fit", "Photo's shape"],
        ],
      },
      {
        key: "orient",
        label: "Turn pages",
        type: "segmented",
        choices: [
          ["auto", "To fit"],
          ["portrait", "Upright"],
          ["landscape", "Sideways"],
        ],
        when: (o) => o.page !== "fit",
      },
      { key: "margin", label: "Margin", type: "number", min: 0, max: 50, unit: "mm" },
      {
        key: "maxSide",
        label: "Photo size",
        type: "chips",
        choices: [
          [1200, "Small"],
          [2000, "Medium"],
          [3000, "Large"],
          [0, "Full"],
        ],
      },
      { key: "quality", label: "Quality", type: "slider", min: 40, max: 100, ends: ["Smaller file", "Sharper"] },
    ],
  },
  job: {
    tool: "images-pdf",
    opts: (o) => ({
      page: o.page,
      orient: o.orient,
      marginMm: o.margin,
      maxSide: o.maxSide,
      quality: o.quality,
      name: "photos",
    }),
  },
  checks: [
    "one page each, turned to suit its photo, and the xref is exact (engine test pages_and_offsets_are_right)",
    "edge: a transparent PNG lands on white (engine)",
    "invalid: a file that isn't a picture stops the PDF with a clear message (engine test)",
  ],
});

// Its output is a PDF, so Send to lists PDF tools.
export default { ...def, io: { in: "image[]", out: "pdf" } } as typeof def;
