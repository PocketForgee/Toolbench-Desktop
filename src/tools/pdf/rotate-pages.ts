import { pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { angle: number; pages: string };

export default pdfTool<Opt>({
  id: "rotate-pages",
  name: "Rotate Pages",
  keywords: ["rotate pdf", "turn pdf pages", "fix sideways pdf", "rotate pdf page 90", "flip pdf upside down"],
  about:
    "Turn all pages, or just the ones you name, a quarter or half turn. Nothing is redrawn, so quality and text stay exactly as they were.",
  options: {
    defaults: { angle: 90, pages: "all" },
    fields: [
      {
        key: "angle",
        label: "Turn",
        type: "chips",
        choices: [
          [90, "Right"],
          [270, "Left"],
          [180, "Upside down"],
        ],
      },
      pagesField(),
    ],
  },
  op: (o) => ({ op: "rotate", pages: o.pages, angle: o.angle }),
  checks: [
    "page 2 turns 90\u00b0 and reads sideways; page 1 is untouched (engine test)",
    "edge: every fixture turns and keeps the same lines of text (engine golden)",
    "invalid: a page that doesn't exist says how many there are",
  ],
});
