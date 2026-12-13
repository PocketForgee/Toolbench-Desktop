import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "powerpoint-to-pdf",
  name: "PowerPoint to PDF",
  keywords: ["powerpoint to pdf", "pptx to pdf", "slides to pdf", "convert presentation to pdf", "ppt to pdf"],
  about:
    "Turn a PowerPoint (.pptx) into a PDF with one page per slide, the slide's shape, its titles, points, tables and pictures in order. Positions, themes, shapes and animations aren't kept: it's a readable handout, not a copy.",
  in: "file[]",
  file: {
    accept: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    exts: ["pptx", "pptm", "ppsx", "potx"],
    reject: "Not a PowerPoint (.pptx) file.",
    noun: ["presentation", "presentations"],
    hint: "PowerPoint files (.pptx). Old .ppt files need saving as .pptx first.",
  },
  op: () => ({ op: "toPdf", from: "pptx" }),
  checks: [
    "4 slides make 4 wide pages with their titles, bullets and table (engine golden documents_become_pdfs)",
    "edge: a sub-point is set in under its point",
    "invalid: a file that isn't a .pptx says so",
  ],
});
