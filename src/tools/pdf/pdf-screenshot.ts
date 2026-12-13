import { pdfTool } from "../_lib/pdftool";

type Opt = { page: number; scale: number; trim: boolean };

export default pdfTool<Opt>({
  id: "pdf-screenshot",
  name: "PDF Screenshot",
  keywords: ["pdf screenshot", "capture pdf page", "pdf page snapshot", "crop pdf page image", "pdf to png sharp"],
  about:
    "Take a sharp picture of one page, up to four times its size, with the white edges trimmed off if you like. Good for slides, chats and docs.",
  out: "image[]",
  options: {
    defaults: { page: 1, scale: 2, trim: true },
    fields: [
      { key: "page", label: "Page", type: "number", min: 1, max: 100000 },
      {
        key: "scale",
        label: "Size",
        type: "chips",
        choices: [
          [1, "1×"],
          [2, "2×"],
          [3, "3×"],
          [4, "4×"],
        ],
      },
      { key: "trim", label: "Trim white edges", type: "toggle" },
    ],
  },
  op: (o) => ({ op: "shot", page: o.page, scale: o.scale, trim: o.trim }),
  checks: [
    "page 1 comes out as a PNG (engine golden exports_find_what_is_in_the_pages)",
    "edge: trimming cuts the white round the text, so the picture is smaller than the page",
    "invalid: page 9 of a 3-page PDF says there's no page 9",
  ],
});
