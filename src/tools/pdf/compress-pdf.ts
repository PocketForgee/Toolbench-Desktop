import { pdfTool } from "../_lib/pdftool";

type Opt = { level: string };

export default pdfTool<Opt>({
  id: "compress-pdf",
  name: "Compress PDF",
  keywords: ["compress pdf", "reduce pdf size", "make pdf smaller", "shrink pdf for email", "pdf size reducer"],
  about:
    "Make a PDF smaller to email or upload: pictures are re-saved at a lower size and quality (Smallest makes photos softer), and the file's insides are packed tighter. Text stays sharp and selectable.",
  options: {
    defaults: { level: "balanced" },
    fields: [
      {
        key: "level",
        label: "How small",
        type: "segmented",
        choices: [
          ["light", "A little"],
          ["balanced", "Balanced"],
          ["strong", "Smallest"],
        ],
      },
    ],
  },
  op: (o) => ({ op: "compress", level: o.level }),
  checks: [
    "500 pages pack at least 10% smaller with text intact (engine golden conversions_keep_pages_and_text)",
    "edge: a picture that wouldn't get smaller is left as it was",
    "invalid: a PDF that can't get smaller says it's already as small as it gets",
  ],
});
