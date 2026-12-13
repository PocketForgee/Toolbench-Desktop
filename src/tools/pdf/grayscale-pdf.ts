import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "grayscale-pdf",
  name: "Grayscale PDF",
  keywords: [
    "grayscale pdf",
    "black and white pdf",
    "convert pdf to gray",
    "remove color from pdf",
    "save printer ink pdf",
  ],
  about:
    "Turn every colour in a PDF to shades of gray: text, drawings and pictures. Saves colour ink, and prints the same on any printer. Text stays selectable.",
  op: () => ({ op: "grayscale" }),
  checks: [
    "the blue link text and the scan's photo render gray to within 6 levels (engine golden conversions_keep_pages_and_text)",
    "edge: every fixture keeps its pages and text",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
