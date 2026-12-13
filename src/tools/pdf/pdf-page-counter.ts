import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-page-counter",
  name: "PDF Page Counter",
  keywords: ["count pdf pages", "how many pages pdf", "pdf page count", "page counter", "number of pages"],
  about: "Count the pages in one PDF or a whole batch: each file's count at once, without opening them one by one.",
  out: "text",
  op: () => ({ op: "count" }),
  checks: [
    "three pages read as 3 pages (engine test reports_read_the_file)",
    "edge: several files list a count under each name",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
