import { need, pagesField, pdfTool } from "../_lib/pdftool";

type Opt = {
  text: string;
  size: number;
  opacity: number;
  angle: number;
  color: string;
  at: string;
  tile: boolean;
  under: boolean;
  pages: string;
};

export default pdfTool<Opt>({
  id: "add-watermark",
  name: "Add Watermark",
  keywords: [
    "add watermark to pdf",
    "pdf watermark text",
    "stamp confidential on pdf",
    "draft watermark pdf",
    "watermark every page",
  ],
  about:
    "Write a word or line across the pages of a PDF, like CONFIDENTIAL or DRAFT: see-through, turned, once in the middle or tiled over the whole page. Accented, Greek and Cyrillic letters work too.",
  options: {
    defaults: {
      text: "CONFIDENTIAL",
      size: 60,
      opacity: 20,
      angle: 45,
      color: "#b03a2e",
      at: "c",
      tile: false,
      under: false,
      pages: "all",
    },
    fields: [
      { key: "text", label: "Text", type: "text", placeholder: "CONFIDENTIAL" },
      { key: "size", label: "Size", type: "slider", min: 12, max: 200 },
      { key: "opacity", label: "Strength", type: "slider", min: 5, max: 100, ends: ["Faint", "Solid"] },
      {
        key: "angle",
        label: "Angle",
        type: "chips",
        choices: [
          [0, "Flat"],
          [45, "45°"],
          [-45, "−45°"],
          [90, "Up"],
        ],
      },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "at",
        label: "Where",
        type: "select",
        choices: [
          ["tl", "Top left"],
          ["tc", "Top middle"],
          ["tr", "Top right"],
          ["c", "Middle"],
          ["bl", "Bottom left"],
          ["bc", "Bottom middle"],
          ["br", "Bottom right"],
        ],
        when: (o) => !o.tile,
      },
      { key: "tile", label: "Repeat over the page", type: "toggle" },
      {
        key: "under",
        label: "Behind the page's content",
        type: "toggle",
        hint: "Stays readable over pictures when off.",
      },
      pagesField("Pages", "all"),
    ],
  },
  op: (o) => ({
    op: "stamp",
    pages: o.pages,
    marks: [
      {
        text: need(o.text, "the watermark text"),
        size: o.size,
        opacity: o.opacity / 100,
        angle: o.angle,
        color: o.color,
        at: o.at,
        tile: o.tile,
        under: o.under,
        bold: true,
        role: "watermark",
      },
    ],
  }),
  checks: [
    "CONFIDENTIAL at 45\u00b0 reads back from page 1, and Remove PDF Watermark takes it off again (engine golden marks_land_on_every_page)",
    "edge: a turned page gets the watermark the way it's read",
    "invalid: no text asks for the watermark text",
  ],
});
