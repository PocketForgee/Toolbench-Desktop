import { own } from "../_lib/graphic";
import { composeTool } from "../_lib/imagetool";

type Opt = { size: string; page: string };

/** Photo sizes in mm. Rules change: always check the issuing office's current requirements. */
const SIZES: Record<string, [string, number, number]> = {
  "35x45": ["35 × 45 mm (India, UK, EU, Schengen, Australia)", 35, 45],
  "51x51": ["2 × 2 in (USA, India OCI/visa)", 50.8, 50.8],
  "33x48": ["33 × 48 mm (China visa)", 33, 48],
  "50x70": ["50 × 70 mm (Canada)", 50, 70],
  "35x35": ["35 × 35 mm", 35, 35],
  "25x35": ["25 × 35 mm (stamp size)", 25, 35],
};
const PAGES: Record<string, [string, number, number]> = {
  "4x6": ["4 × 6 in photo paper", 101.6, 152.4],
  a4: ["A4", 210, 297],
  letter: ["US Letter", 215.9, 279.4],
};

export default composeTool<Opt>({
  id: "passport-and-id-photo-maker-print-sheet",
  name: "Passport & ID Photo Maker (print sheet)",
  keywords: ["passport photo", "passport size photo sheet", "id photo print", "visa photo 2x2"],
  about:
    "Make a sheet of passport or ID photos at the exact size to print at any photo shop: pick the size and paper, and the photo is cropped to fill each box at 300 dpi with cut lines. Crop it first so the head is centred and fills about 70% of the height, on a plain light background. Check the current rules of the office you're applying to.",
  suffix: "",
  out: "passport-photos",
  file: { many: false, hint: "One photo, face to camera, plain light background." },
  checks: [
    "35×45 mm photos on 4×6 in paper make a 1200×1800 px sheet (engine test grid_and_sheet_sizes)",
    "edge: copies fill the page, centred, with cut lines (engine)",
    "invalid: a photo bigger than the page is refused (engine test)",
  ],
  options: {
    defaults: { size: "35x45", page: "4x6" },
    fields: [
      { key: "size", label: "Photo size", type: "select", choices: Object.entries(SIZES).map(([k, v]) => [k, v[0]]) },
      {
        key: "page",
        label: "Paper",
        type: "segmented",
        choices: Object.entries(PAGES).map(([k, v]) => [k, v[0].split(" photo")[0]!]),
      },
    ],
  },
  layout: (o) => {
    const [, fw, fh] = own(SIZES, o.size) ?? SIZES["35x45"]!;
    const [, pw, ph] = own(PAGES, o.page) ?? PAGES["4x6"]!;
    return { kind: "sheet", pageWMm: pw, pageHMm: ph, photoWMm: fw, photoHMm: fh, dpi: 300, gapMm: 2, repeat: true };
  },
  encode: () => ({ format: "jpg", quality: 95, dpi: 300 }),
});
