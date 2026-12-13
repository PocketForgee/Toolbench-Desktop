import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-version-checker",
  name: "PDF Version Checker",
  keywords: ["pdf version", "pdf/a check", "is pdf linearized", "pdf compatibility", "pdf standard checker"],
  about:
    "Shows the PDF version, whether it claims PDF/A (archive), fast web view, tags for screen readers, how many times it was saved, and what made it.",
  out: "text",
  op: () => ({ op: "version" }),
  checks: [
    "a 1.x file reads its version (engine test)",
    "edge: a PDF/A-2b claim in the XMP is found (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
