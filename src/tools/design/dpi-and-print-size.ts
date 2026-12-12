import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { width: number; height: number; dpi: number };

const SIZES: [string, number, number][] = [
  // inches, portrait
  ["Passport photo 35 × 45 mm", 35 / 25.4, 45 / 25.4],
  ["4 × 6 in photo", 4, 6],
  ["5 × 7 in photo", 5, 7],
  ["8 × 10 in", 8, 10],
  ["A5 148 × 210 mm", 148 / 25.4, 210 / 25.4],
  ["A4 210 × 297 mm", 210 / 25.4, 297 / 25.4],
  ["US Letter 8.5 × 11 in", 8.5, 11],
  ["A3 297 × 420 mm", 297 / 25.4, 420 / 25.4],
  ["A2 420 × 594 mm", 420 / 25.4, 594 / 25.4],
];

export const quality = (dpi: number) =>
  dpi >= 300 ? "Sharp" : dpi >= 200 ? "Good" : dpi >= 150 ? "Fair" : "Soft, will look blurry";

const def: ToolDef<null, CalcResult, Opt> = {
  id: "dpi-and-print-size",
  name: "DPI & Print Size",
  category: "Design",
  template: "calculator",
  keywords: ["dpi calculator", "print size", "pixels to inches", "pixels to cm", "ppi", "photo print quality"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "How big a photo prints at a given DPI, and how sharp it will look at common print sizes: 300 DPI is sharp, 150 is the lowest that still looks fine at arm's length.",
  options: {
    defaults: { width: 4000, height: 3000, dpi: 300 },
    fields: [
      { key: "width", label: "Width", type: "number", min: 1, unit: "px" },
      { key: "height", label: "Height", type: "number", min: 1, unit: "px" },
      { key: "dpi", label: "Print at", type: "number", min: 1, unit: "DPI" },
    ],
  },
  async run(_, o) {
    const ok = (x: number) => Number.isFinite(x) && x >= 1 && x < 1e6;
    if (!ok(o.width) || !ok(o.height)) throw new ToolError("Enter the width and height in pixels.");
    if (!ok(o.dpi)) throw new ToolError("Enter the DPI, like 300.");
    const wi = o.width / o.dpi,
      hi = o.height / o.dpi;
    const f = (x: number) => String(+x.toFixed(2));
    const long = Math.max(o.width, o.height),
      short = Math.min(o.width, o.height);
    return {
      primary: { label: `At ${o.dpi} DPI`, value: `${f(wi)} × ${f(hi)} in (${f(wi * 2.54)} × ${f(hi * 2.54)} cm)` },
      rows: [
        ["Megapixels", f((o.width * o.height) / 1e6)],
        ["Largest sharp print (300 DPI)", `${f(o.width / 300)} × ${f(o.height / 300)} in`],
      ],
      table: {
        caption: "This photo at common print sizes",
        head: ["Print size", "Effective DPI", "Quality"],
        rows: SIZES.map(([name, w, h]) => {
          // Rotate the paper to match the photo's orientation.
          const dpi = Math.floor(Math.min(long / Math.max(w, h), short / Math.min(w, h)));
          return [name, String(dpi), quality(dpi)];
        }),
      },
    };
  },
  examples: [
    {
      name: "a 12 MP photo",
      input: null,
      expect: (r) =>
        r.primary.value === "13.33 × 10 in (33.87 × 25.4 cm)" &&
        r.table!.rows[5]!.join() === "A4 210 × 297 mm,342,Sharp" &&
        r.table!.rows[8]![2] === "Fair",
    },
    {
      name: "edge: small image is soft on A4",
      input: null,
      opts: { width: 1080, height: 1080, dpi: 72 },
      expect: (r) => r.primary.value.startsWith("15 × 15 in") && r.table!.rows[5]![2] === "Soft, will look blurry",
    },
    { name: "invalid: no DPI", input: null, opts: { dpi: 0 }, error: "DPI" },
  ],
};
export default def;
