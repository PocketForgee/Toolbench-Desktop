import { pdfTool } from "../_lib/pdftool";

type Opt = { which: string };

export default pdfTool<Opt>({
  id: "extract-odd-or-even-pages",
  name: "Extract Odd or Even Pages",
  keywords: ["odd pages pdf", "even pages pdf", "print odd pages", "separate odd even", "every other page"],
  about:
    "Keep only the odd pages (1, 3, 5\u2026) or only the even ones. Useful for printing both sides on a printer that only prints one.",
  options: {
    defaults: { which: "odd" },
    fields: [
      {
        key: "which",
        label: "Keep",
        type: "segmented",
        choices: [
          ["odd", "Odd pages"],
          ["even", "Even pages"],
        ],
      },
    ],
  },
  op: (o) => ({ op: "pages", pages: o.which, suffix: `-${o.which}` }),
  checks: [
    "even of five pages keeps 2 and 4 (engine test page_ranges_read_like_people_write_them)",
    "edge: a one-page PDF has no even pages and says so",
    "invalid: a file that isn't a PDF says so",
  ],
});
