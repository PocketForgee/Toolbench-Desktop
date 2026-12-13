import { pdfTool } from "../_lib/pdftool";

type Opt = { under: string; first: boolean };

export default pdfTool<Opt>({
  id: "add-letterhead-overlay-pdf",
  name: "Add Letterhead / Overlay PDF",
  keywords: [
    "add letterhead to pdf",
    "overlay pdf on pdf",
    "pdf background template",
    "print on letterhead pdf",
    "stamp pdf with another pdf",
  ],
  about:
    "Lay a letterhead, a form background or a stamp from another PDF under or over every page of your document. If both have the same number of pages, they're matched page by page.",
  file: { many: true, ordered: true, hint: "Pick your document first, then the letterhead PDF." },
  options: {
    defaults: { under: "under", first: false },
    fields: [
      {
        key: "under",
        label: "Letterhead goes",
        type: "segmented",
        choices: [
          ["under", "Under the page"],
          ["over", "Over the page"],
        ],
      },
      { key: "first", label: "First page only", type: "toggle" },
    ],
  },
  op: (o) => ({ op: "overlay", under: o.under === "under", first: o.first }),
  checks: [
    "a letterhead's text shows on all 4 pages of a mixed-size PDF (engine golden marks_across_files_and_secure_redaction)",
    "edge: a page of a different size gets the letterhead fitted to it",
    "invalid: one PDF asks for the letterhead too",
  ],
});
