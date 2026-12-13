import { SIDES_FIELDS, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = { pages: string; top: number; right: number; bottom: number; left: number };

export default pdfTool<Opt>({
  id: "crop-pdf",
  name: "Crop PDF",
  keywords: ["crop pdf", "trim pdf margins", "cut pdf edges", "remove white border pdf", "pdf cropper"],
  about:
    "Trim each side of the pages by the millimetres you set, as the page is seen (turned pages too). The page shrinks to what's left, for reading and printing alike.",
  options: {
    defaults: { pages: "all", top: 10, right: 10, bottom: 10, left: 10 },
    fields: [pagesField(), ...SIDES_FIELDS],
  },
  op: (o) => ({ op: "crop", pages: o.pages, top: o.top, right: o.right, bottom: o.bottom, left: o.left }),
  checks: [
    "10 mm off each side of A4 leaves 190 \u00d7 277 mm (engine test rotate_crop_margins_resize)",
    "edge: on a turned page, 'top' means the top as you read it",
    "invalid: cutting more than the page holds asks for smaller amounts",
  ],
});
