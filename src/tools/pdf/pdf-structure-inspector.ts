import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-structure-inspector",
  name: "PDF Structure Inspector",
  keywords: ["pdf structure", "pdf objects", "inspect pdf internals", "pdf xref", "pdf debugger"],
  about:
    "Look inside a PDF: objects by kind, streams and their compression, the cross-reference type, saves, bookmarks, form fields and any JavaScript.",
  out: "text",
  op: () => ({ op: "structure" }),
  checks: [
    "three pages report Pages: 3 (engine test)",
    "edge: a broken cross-reference is rebuilt and still reported (engine golden)",
    "invalid: a file that isn't a PDF says so",
  ],
});
