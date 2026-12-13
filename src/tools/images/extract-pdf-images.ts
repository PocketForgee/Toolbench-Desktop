import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "extract-pdf-images",
  name: "Extract PDF Images",
  keywords: [
    "extract images from pdf",
    "save pictures from pdf",
    "pdf image extractor",
    "get photos out of pdf",
    "pdf embedded images",
  ],
  about:
    "Save every picture inside a PDF at its own full size: photos come out as the JPGs they were stored as, untouched, and the rest as PNG. Repeats are saved once.",
  category: "Images",
  out: "image[]",
  op: () => ({ op: "images" }),
  checks: [
    "the scan's photo comes out as its own JPEG bytes (engine golden exports_find_what_is_in_the_pages)",
    "edge: a logo on every page is saved once",
    "invalid: a PDF with no pictures says so",
  ],
});
