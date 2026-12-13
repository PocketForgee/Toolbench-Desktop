import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-color-space-inspector",
  name: "PDF Color Space Inspector",
  keywords: ["pdf color space", "is pdf cmyk or rgb", "pdf print colours", "spot colours pdf", "pdf icc profile"],
  about:
    "Check whether a PDF is in RGB (screen) or CMYK (print) colour: the page drawing, each picture's colour space, spot colours and the printing condition.",
  out: "text",
  op: () => ({ op: "colors" }),
  checks: [
    "a plain PDF reports its drawing colours (engine test)",
    "edge: a scanned page's JPEG is counted as a picture in RGB or gray",
    "invalid: a file that isn't a PDF says so",
  ],
});
