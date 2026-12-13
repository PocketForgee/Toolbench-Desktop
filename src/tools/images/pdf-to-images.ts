import { DPI_FIELD, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { format: string; dpi: number; pages: string };

export default pdfTool<Opt>({
  id: "pdf-to-images",
  name: "PDF to Images",
  keywords: ["pdf to images", "pdf pages to pictures", "export pdf as images", "pdf to jpg png webp", "rasterize pdf"],
  about:
    "Save every page of a PDF as a picture: JPG for photos, PNG for crisp text and drawings, or WebP for the smallest files.",
  category: "Images",
  out: "image[]",
  options: {
    defaults: { format: "jpg", dpi: 150, pages: "all" },
    fields: [
      {
        key: "format",
        label: "Format",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["png", "PNG"],
          ["webp", "WebP"],
        ],
      },
      DPI_FIELD,
      pagesField("Pages", "all"),
    ],
  },
  op: (o) => ({ op: "render", format: o.format, dpi: o.dpi, pages: o.pages, quality: 85 }),
  checks: [
    "page 1 of every fixture comes out in each format (engine golden exports_read_every_fixture)",
    "edge: 500 pages come out one picture each, numbered in order",
    "invalid: a file that isn't a PDF says so",
  ],
});
