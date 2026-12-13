import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-size-analyzer",
  name: "PDF Size Analyzer",
  keywords: ["why is my pdf so big", "pdf size breakdown", "pdf file size", "analyze pdf size", "large pdf"],
  about:
    "Find out what makes a PDF heavy: pictures, fonts, page drawings or attachments, with the largest pictures listed. Points you to Compress PDF when pictures dominate.",
  out: "text",
  op: () => ({ op: "sizeReport" }),
  checks: [
    "fonts show up in the breakdown (engine test)",
    "edge: a scanned PDF is mostly pictures",
    "invalid: a file that isn't a PDF says so",
  ],
});
