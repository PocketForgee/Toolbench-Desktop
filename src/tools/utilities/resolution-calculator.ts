import { calc, num, row } from "../_lib/calc";

type Opt = { w: number; h: number; inches: number; newW: number; dpi: number };

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const COMMON: [string, number][] = [
  ["1:1", 1],
  ["5:4", 1.25],
  ["4:3", 4 / 3],
  ["3:2", 1.5],
  ["16:10", 1.6],
  ["5:3", 5 / 3],
  ["16:9", 16 / 9],
  ["2:1", 2],
  ["21:9", 64 / 27],
  ["32:9", 32 / 9],
  ["9:16", 9 / 16],
  ["3:4", 0.75],
  ["2:3", 2 / 3],
  ["4:5", 0.8],
];

// Ratio by GCD and the nearest common name; PPI = diagonal pixels ÷ diagonal inches. Checks: 1920×1080 → 16:9,
// 2.07 MP; on 24" → 91.79 PPI; scaled to 1280 wide → 1280×720; at 300 dpi prints 6.4 × 3.6 in.
const def = calc<Opt>({
  id: "resolution-calculator",
  name: "Resolution Calculator",
  category: "Utilities",
  keywords: [
    "resolution calculator",
    "aspect ratio calculator",
    "ppi calculator",
    "megapixels",
    "resize keep aspect ratio",
    "pixels to print size",
  ],
  about:
    "Aspect ratio, megapixels and pixel density of any resolution, the matching height when you resize, and how big it prints.",
  options: {
    defaults: { w: 1920, h: 1080, inches: 24, newW: 1280, dpi: 300 },
    fields: [
      { key: "w", label: "Width", type: "number", min: 1, max: 1e6, step: 1, unit: "px" },
      { key: "h", label: "Height", type: "number", min: 1, max: 1e6, step: 1, unit: "px" },
      {
        key: "inches",
        label: "Screen size, diagonal (0 to skip)",
        type: "number",
        min: 0,
        max: 1000,
        step: 0.1,
        unit: "in",
      },
      { key: "newW", label: "Resize to width", type: "number", min: 1, max: 1e6, step: 1, unit: "px" },
      { key: "dpi", label: "Print at", type: "number", min: 1, max: 4800, step: 1, unit: "dpi" },
    ],
  },
  async run(_, o) {
    const w = Math.round(num(o.w, "Width", 1, 1e6));
    const h = Math.round(num(o.h, "Height", 1, 1e6));
    const g = gcd(w, h);
    const r = w / h;
    const near = COMMON.reduce((a, c) => (Math.abs(c[1] - r) < Math.abs(a[1] - r) ? c : a));
    const nw = Math.round(num(o.newW, "New width", 1, 1e6));
    const dpi = num(o.dpi, "Print resolution", 1, 4800);
    const inches = num(o.inches, "Screen size", 0, 1000);
    const diag = Math.hypot(w, h);
    const exact = `${w / g}:${h / g}`;
    return {
      primary: {
        label: "aspect ratio",
        value: exact === near[0] || Math.abs(near[1] - r) > 0.01 ? exact : `${near[0]} (exactly ${exact})`,
      },
      rows: [
        ["Megapixels", `${((w * h) / 1e6).toFixed(2)} MP`],
        ["Decimal ratio", `${r.toFixed(4)}:1`],
        ...(inches
          ? ([
              ["Pixel density", `${(diag / inches).toFixed(2)} PPI`],
              ["Screen", `${((w / diag) * inches).toFixed(1)} × ${((h / diag) * inches).toFixed(1)} in`],
            ] as [string, string][])
          : []),
        [`Resized to ${nw} wide`, `${nw} × ${Math.round((nw * h) / w)}`],
        [
          `Print size at ${dpi} dpi`,
          `${(w / dpi).toFixed(2)} × ${(h / dpi).toFixed(2)} in (${((w / dpi) * 2.54).toFixed(1)} × ${((h / dpi) * 2.54).toFixed(1)} cm)`,
        ],
      ],
    };
  },
  examples: [
    {
      name: "Full HD on a 24-inch screen",
      input: null,
      expect: (o) =>
        o.primary.value === "16:9" &&
        row(o, "Megapixels") === "2.07 MP" &&
        row(o, "Pixel density") === "91.79 PPI" &&
        row(o, "Resized to 1280 wide") === "1280 × 720",
    },
    {
      name: "phone resolution",
      input: null,
      opts: { w: 1080, h: 2400, inches: 6.5 },
      expect: (o) => o.primary.value === "9:20" && row(o, "Pixel density") === "404.89 PPI",
    },
    {
      name: "edge: 1366×768 is nearly 16:9",
      input: null,
      opts: { w: 1366, h: 768, inches: 0 },
      expect: (o) => o.primary.value === "16:9 (exactly 683:384)" && row(o, "Pixel density") === undefined,
    },
    { name: "invalid: no height", input: null, opts: { h: 0 }, error: "Height" },
  ],
});
export default def;
