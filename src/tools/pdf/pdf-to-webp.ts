import { QUALITY_FIELD } from "../_lib/imagetool";
import { DPI_FIELD, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { dpi: number; pages: string; quality: number };

export default pdfTool<Opt>({
  id: "pdf-to-webp",
  name: "PDF to WebP",
  keywords: ["pdf to webp", "pdf page to webp", "small pdf images for web", "pdf to web picture", "convert pdf webp"],
  about:
    "Turn each page of a PDF into a WebP picture: smaller files than JPG for websites and chats. Pick the pages, or leave all.",
  out: "image[]",
  options: {
    defaults: { dpi: 150, pages: "all", quality: 85 },
    fields: [DPI_FIELD, pagesField("Pages", "all"), QUALITY_FIELD],
  },
  op: (o) => ({ op: "render", format: "webp", dpi: o.dpi, pages: o.pages, quality: o.quality }),
  checks: [
    "page 1 of every fixture comes out as a WEBP (engine golden exports_read_every_fixture)",
    "edge: a turned page comes out the way it's read, and form fields show what was typed",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
