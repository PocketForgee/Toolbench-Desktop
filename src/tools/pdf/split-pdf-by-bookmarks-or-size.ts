import { pdfTool } from "../_lib/pdftool";

type Opt = { mode: string; mb: number };

export default pdfTool<Opt>({
  id: "split-pdf-by-bookmarks-or-size",
  name: "Split PDF by Bookmarks or Size",
  keywords: [
    "split pdf by bookmarks",
    "split pdf by chapter",
    "split pdf by size",
    "pdf too big for email",
    "split pdf mb",
  ],
  about:
    "Split at each top-level bookmark, so every chapter becomes its own PDF named after it. Or split into parts small enough to email, like under 10 MB each.",
  options: {
    defaults: { mode: "bookmarks", mb: 10 },
    fields: [
      {
        key: "mode",
        label: "Split",
        type: "segmented",
        choices: [
          ["bookmarks", "By bookmarks"],
          ["size", "By file size"],
        ],
      },
      {
        key: "mb",
        label: "Most each part may weigh",
        type: "number",
        min: 0.1,
        max: 2000,
        step: 0.5,
        unit: "MB",
        when: (o) => o.mode === "size",
      },
    ],
  },
  op: (o) => ({ op: "split", mode: o.mode, mb: o.mb }),
  checks: [
    "three chapters make Introduction, Methods and Results files (engine golden)",
    "edge: a single page bigger than the limit gets its own part, and the report says so",
    "invalid: a PDF with no bookmarks says to split by ranges instead",
  ],
});
