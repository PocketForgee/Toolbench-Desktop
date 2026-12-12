import { own } from "../_lib/graphic";
import { composeTool } from "../_lib/imagetool";

type Opt = { page: string; photo: string; repeat: boolean };

const PAGES: Record<string, [string, number, number]> = {
  "4x6": ["4 × 6 in photo paper", 101.6, 152.4],
  "5x7": ["5 × 7 in", 127, 177.8],
  a4: ["A4", 210, 297],
  letter: ["US Letter", 215.9, 279.4],
};
const PHOTOS: Record<string, [string, number, number]> = {
  wallet: ["Wallet 2.5 × 3.5 in", 63.5, 88.9],
  "3x5": ["3.5 × 5 in", 88.9, 127],
  "4x6": ["4 × 6 in", 101.6, 152.4],
  "5x7": ["5 × 7 in", 127, 177.8],
  sq: ["Square 3 × 3 in", 76.2, 76.2],
  a6: ["A6 (105 × 148 mm)", 105, 148],
};

export default composeTool<Opt>({
  id: "photo-print-layout-4x6-a4-sheets",
  name: "Photo Print Layout (4x6 / A4 sheets)",
  keywords: ["print photos on a4", "photo print layout", "multiple photos on one page", "wallet size prints"],
  about:
    "Lay photos out at real print sizes on one page (4×6 photo paper, A4 or Letter) at 300 dpi, with thin cut lines, ready to print at 100% scale. Each photo is cropped to fill its box.",
  suffix: "",
  out: "print-sheet",
  checks: [
    "a 4×6 in page at 300 dpi is exactly 1200×1800 px (engine test grid_and_sheet_sizes)",
    "edge: 'fill with copies' repeats the first photo in every slot (engine)",
    "invalid: a photo bigger than the page is refused (engine test)",
  ],
  options: {
    defaults: { page: "a4", photo: "4x6", repeat: false },
    fields: [
      { key: "page", label: "Page", type: "select", choices: Object.entries(PAGES).map(([k, v]) => [k, v[0]]) },
      { key: "photo", label: "Each photo", type: "select", choices: Object.entries(PHOTOS).map(([k, v]) => [k, v[0]]) },
      { key: "repeat", label: "Fill the page with copies of the first photo", type: "toggle" },
    ],
  },
  layout: (o) => {
    const [, pw, ph] = own(PAGES, o.page) ?? PAGES.a4!;
    const [, fw, fh] = own(PHOTOS, o.photo) ?? PHOTOS["4x6"]!;
    // Turn the page if the photos fit better across.
    const fits = (W: number, H: number) => Math.floor((W - 3) / (fw + 3)) * Math.floor((H - 3) / (fh + 3));
    const [W, H] = fits(ph, pw) > fits(pw, ph) ? [ph, pw] : [pw, ph];
    return { kind: "sheet", pageWMm: W, pageHMm: H, photoWMm: fw, photoHMm: fh, dpi: 300, gapMm: 3, repeat: o.repeat };
  },
  encode: () => ({ format: "jpg", quality: 95, dpi: 300 }),
});
