import { pdfTool } from "../_lib/pdftool";

type Opt = { reverse: boolean };

export default pdfTool<Opt>({
  id: "merge-front-and-back-scans",
  name: "Merge Front & Back Scans",
  keywords: [
    "merge front and back scans",
    "duplex scan merge",
    "interleave pdf pages",
    "two sided scanning",
    "collate scans",
  ],
  about:
    "Scanned the fronts, then turned the stack over and scanned the backs? Pick both PDFs (fronts first) and get the pages in reading order. One PDF with all fronts then all backs works too.",
  file: { many: true, ordered: true, hint: "Pick the fronts PDF, then the backs PDF. Or one PDF with both." },
  options: {
    defaults: { reverse: true },
    fields: [
      {
        key: "reverse",
        label: "Backs were scanned last page first",
        type: "toggle",
        hint: "Usual when you flip the stack over.",
      },
    ],
  },
  op: (o) => ({ op: "interleave", name: "scans", reverse: o.reverse }),
  checks: [
    "fronts 1, 3, 5 and backs 6, 4, 2 come out 1 to 6 (engine test split_merge_and_interleave)",
    "edge: one more front than backs puts the extra page at the end and says so",
    "invalid: one PDF with an odd page count asks for two files instead",
  ],
});
