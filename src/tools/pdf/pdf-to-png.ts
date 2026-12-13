import { DPI_FIELD, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { dpi: number; pages: string };

export default pdfTool<Opt>({
  id: "pdf-to-png",
  name: "PDF to PNG",
  keywords: ["pdf to png", "pdf page to png", "lossless pdf image", "pdf to transparent png", "convert pdf to png"],
  about:
    "Turn each page of a PDF into a PNG: no blur round text and lines, best for diagrams and slides. Pick the pages, or leave all.",
  out: "image[]",
  options: { defaults: { dpi: 150, pages: "all" }, fields: [DPI_FIELD, pagesField("Pages", "all")] },
  op: (o) => ({ op: "render", format: "png", dpi: o.dpi, pages: o.pages }),
  checks: [
    "page 1 of every fixture comes out as a PNG (engine golden exports_read_every_fixture)",
    "edge: a turned page comes out the way it's read, and form fields show what was typed",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
