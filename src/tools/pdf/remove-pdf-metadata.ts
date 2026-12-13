import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "remove-pdf-metadata",
  name: "Remove PDF Metadata",
  keywords: [
    "remove pdf metadata",
    "strip pdf author",
    "clean pdf before sharing",
    "pdf privacy",
    "delete pdf properties",
  ],
  about:
    "Remove the hidden details before you share: author, title, the apps and dates, and XMP blocks. The pages stay as they are, and the report lists what was removed.",
  out: "pdf[]",
  op: () => ({ op: "strip" }),
  checks: [
    "a title written then stripped reads back empty (engine test)",
    "edge: every fixture keeps its text page for page (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
