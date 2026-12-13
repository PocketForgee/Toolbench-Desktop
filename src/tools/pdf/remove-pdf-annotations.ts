import { pdfTool } from "../_lib/pdftool";

type Opt = { links: boolean; forms: boolean };

export default pdfTool<Opt>({
  id: "remove-pdf-annotations",
  name: "Remove PDF Annotations",
  keywords: [
    "remove pdf annotations",
    "delete pdf comments",
    "clear highlights pdf",
    "remove sticky notes pdf",
    "clean pdf markup",
  ],
  about:
    "Remove comments, highlights, sticky notes, drawings and stamps from a PDF. Links and form fields stay unless you switch them off.",
  options: {
    defaults: { links: true, forms: true },
    fields: [
      { key: "links", label: "Keep links", type: "toggle" },
      { key: "forms", label: "Keep form fields", type: "toggle" },
    ],
  },
  op: (o) => ({ op: "unannotate", links: o.links, forms: o.forms }),
  checks: [
    "the highlight and note go and the link stays (engine golden exports_find_what_is_in_the_pages)",
    "edge: removing form fields removes the form too",
    "invalid: a PDF with nothing to remove says so",
  ],
});
