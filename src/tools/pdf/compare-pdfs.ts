import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "compare-pdfs",
  name: "Compare PDFs",
  keywords: [
    "compare pdfs",
    "pdf diff",
    "find differences between pdfs",
    "compare two pdf versions",
    "what changed in pdf",
  ],
  about:
    "See what changed between two versions of a PDF: the lines taken out and put in, page by page. Compares the text, not pictures or layout.",
  out: "text",
  file: { many: true, ordered: true, hint: "Pick the old version first, then the new one." },
  op: () => ({ op: "compare" }),
  checks: [
    "a line added to page 3 shows as + Added line under Page 3 (engine golden marks_across_files_and_secure_redaction)",
    "edge: the same PDF twice says the text is the same",
    "invalid: one PDF asks for two",
  ],
});
