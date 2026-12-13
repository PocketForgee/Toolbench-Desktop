import { pdfTool } from "../_lib/pdftool";

type Opt = { text: string };

export default pdfTool<Opt>({
  id: "remove-pdf-watermark",
  name: "Remove PDF Watermark",
  keywords: [
    "remove watermark from pdf",
    "delete pdf watermark",
    "pdf watermark remover",
    "take off draft stamp",
    "erase confidential stamp pdf",
  ],
  about:
    "Take a text watermark off a PDF: ones marked as watermarks are found on their own, or type the watermark's words to find them. Watermarks that are part of a scanned picture can't be removed.",
  options: {
    defaults: { text: "" },
    fields: [
      {
        key: "text",
        label: "Watermark words (optional)",
        type: "text",
        placeholder: "CONFIDENTIAL",
        hint: "Leave empty to look for marked watermarks only.",
      },
    ],
  },
  op: (o) => ({ op: "unwatermark", text: o.text }),
  checks: [
    "a watermark added here comes off, leaving every page's text as it was (engine golden marks_land_on_every_page)",
    "edge: a watermark inside a reused form is removed everywhere it's drawn",
    "invalid: a PDF with no watermark says none was found",
  ],
});
