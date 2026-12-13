import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-attachment-extractor",
  name: "PDF Attachment Extractor",
  keywords: ["pdf attachments", "extract files from pdf", "embedded files pdf", "pdf portfolio", "save pdf attachment"],
  about: "Save the files hidden inside a PDF: its attachment list and files pinned to pages as notes.",
  out: "file[]",
  op: () => ({ op: "attachments" }),
  checks: [
    "a PDF with no attachments says so (engine golden)",
    "edge: two attachments with one name are saved as name and name (2)",
    "invalid: a file that isn't a PDF says so",
  ],
});
