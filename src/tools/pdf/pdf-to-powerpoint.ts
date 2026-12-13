import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-to-powerpoint",
  name: "PDF to PowerPoint",
  keywords: ["pdf to powerpoint", "pdf to pptx", "pdf to slides", "present a pdf", "convert pdf to ppt"],
  about:
    "Turn each PDF page into a PowerPoint slide, ready to present or add notes to. Each slide is a picture of its page, so it looks exactly the same.",
  out: "file[]",
  op: () => ({ op: "slides" }),
  checks: [
    "four pages make four slides, each with its picture (engine golden office_files_hold_the_content)",
    "edge: mixed page sizes each fit their slide",
    "invalid: a file that isn't a PDF says so",
  ],
});
