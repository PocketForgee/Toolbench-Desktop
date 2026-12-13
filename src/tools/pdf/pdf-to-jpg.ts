import { QUALITY_FIELD } from "../_lib/imagetool";
import { DPI_FIELD, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { dpi: number; pages: string; quality: number };

export default pdfTool<Opt>({
  id: "pdf-to-jpg",
  name: "PDF to JPG",
  keywords: ["pdf to jpg", "pdf to jpeg", "convert pdf pages to images", "save pdf page as photo", "pdf to picture"],
  about: "Turn each page of a PDF into a JPG picture, sharp enough for screens or print. Pick the pages, or leave all.",
  out: "image[]",
  options: {
    defaults: { dpi: 150, pages: "all", quality: 85 },
    fields: [DPI_FIELD, pagesField("Pages", "all"), QUALITY_FIELD],
  },
  op: (o) => ({ op: "render", format: "jpg", dpi: o.dpi, pages: o.pages, quality: o.quality }),
  checks: [
    "page 1 of every fixture comes out as a JPG (engine golden exports_read_every_fixture)",
    "edge: a turned page comes out the way it's read, and form fields show what was typed",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
