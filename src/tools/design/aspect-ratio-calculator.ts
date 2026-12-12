import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { width: number; height: number; newWidth: number; newHeight: number };

const COMMON: [number, number, string][] = [
  [1, 1, "1:1 square"],
  [4, 5, "4:5 portrait post"],
  [4, 3, "4:3 classic screen"],
  [3, 2, "3:2 photo"],
  [16, 10, "16:10 laptop"],
  [16, 9, "16:9 widescreen"],
  [21, 9, "21:9 ultrawide"],
  [9, 16, "9:16 story / reel"],
  [2, 3, "2:3 portrait photo"],
  [1.91, 1, "1.91:1 link preview"],
];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const fmt = (n: number) => String(+n.toFixed(2));

const def: ToolDef<null, CalcResult, Opt> = {
  id: "aspect-ratio-calculator",
  name: "Aspect Ratio Calculator",
  category: "Design",
  template: "calculator",
  keywords: ["aspect ratio", "16:9", "resize keeping ratio", "image dimensions", "video size", "ratio calculator"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Reduces a width and height to their ratio (1920 × 1080 is 16:9), names the nearest common one, and gives the missing side when you resize.",
  options: {
    defaults: { width: 1920, height: 1080, newWidth: 1280, newHeight: 0 },
    fields: [
      { key: "width", label: "Width", type: "number", min: 0 },
      { key: "height", label: "Height", type: "number", min: 0 },
      { key: "newWidth", label: "New width (optional)", type: "number", min: 0 },
      { key: "newHeight", label: "New height (optional)", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const w = o.width,
      h = o.height;
    if (!(w > 0 && h > 0 && w < 1e9 && h < 1e9)) throw new ToolError("Enter a width and height above 0.");
    // Work in hundredths so 1.85 × 1 still reduces.
    const [W, H] = [Math.round(w * 100), Math.round(h * 100)];
    const g = gcd(W, H);
    const [rw, rh] = [W / g, H / g];
    const r = w / h;
    const near = COMMON.reduce((best, c) =>
      Math.abs(Math.log(c[0] / c[1] / r)) < Math.abs(Math.log(best[0] / best[1] / r)) ? c : best,
    );
    const exact = Math.abs(near[0] / near[1] - r) < 1e-9;
    const rows: [string, string][] = [
      ["As a decimal", r.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")],
      [
        "Nearest common ratio",
        exact ? `${near[2]} (exact)` : `${near[2]}, off by ${fmt(Math.abs(near[0] / near[1] / r - 1) * 100)}%`,
      ],
    ];
    if (o.newWidth > 0 && o.newWidth < 1e9) rows.push([`Height at width ${fmt(o.newWidth)}`, fmt(o.newWidth / r)]);
    if (o.newHeight > 0 && o.newHeight < 1e9) rows.push([`Width at height ${fmt(o.newHeight)}`, fmt(o.newHeight * r)]);
    return {
      primary: { label: "Aspect ratio", value: rw <= 9999 && rh <= 9999 ? `${rw}:${rh}` : `${fmt(r)}:1` },
      rows,
      table: {
        caption: "Same shape at common widths",
        head: ["Width", "Height"],
        rows: [320, 640, 1080, 1280, 1920, 2560, 3840].map((x) => [String(x), fmt(x / r)]),
      },
    };
  },
  examples: [
    {
      name: "Full HD",
      input: null,
      expect: (r) =>
        r.primary.value === "16:9" && r.rows![1]![1] === "16:9 widescreen (exact)" && r.rows![2]![1] === "720",
    },
    {
      name: "edge: an odd size, width from height",
      input: null,
      opts: { width: 1366, height: 768, newWidth: 0, newHeight: 1080 },
      expect: (r) =>
        r.primary.value === "683:384" &&
        r.rows![1]![1].startsWith("16:9 widescreen, off by") &&
        r.rows![2]![1] === "1920.94",
    },
    {
      name: "edge: decimal ratios reduce",
      input: null,
      opts: { width: 1.85, height: 1, newWidth: 0 },
      expect: (r) => r.primary.value === "37:20",
    },
    { name: "invalid: zero height", input: null, opts: { height: 0 }, error: "above 0" },
  ],
};
export default def;
