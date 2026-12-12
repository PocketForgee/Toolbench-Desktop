import { ToolError, type ToolDef } from "../../core/types";
import { col, px, SIZE_PRESETS, sizeOf, own } from "../_lib/graphic";

type Opt = { size: string; kind: string; tile: number; fg: string; bg: string; stroke: number };

/** One tile of each pattern, `t` pixels square, drawn in `f`. */
const TILES: Record<string, [label: string, draw: (t: number, f: string, s: number) => string]> = {
  dots: ["Polka dots", (t, f, s) => `<circle cx="${t / 2}" cy="${t / 2}" r="${(t * s) / 40}" fill="${f}"/>`],
  grid: ["Grid", (t, f, s) => `<path d="M${t} 0V${t}H0" fill="none" stroke="${f}" stroke-width="${s / 2}"/>`],
  stripes: [
    "Diagonal stripes",
    (t, f, s) =>
      `<path d="M0 ${t}L${t} 0M${-t / 2} ${t / 2}L${t / 2} ${-t / 2}M${t / 2} ${t * 1.5}L${t * 1.5} ${t / 2}" stroke="${f}" stroke-width="${s}"/>`,
  ],
  checker: [
    "Checkerboard",
    (t, f) =>
      `<rect width="${t / 2}" height="${t / 2}" fill="${f}"/><rect x="${t / 2}" y="${t / 2}" width="${t / 2}" height="${t / 2}" fill="${f}"/>`,
  ],
  zigzag: [
    "Zigzag",
    (t, f, s) =>
      `<path d="M0 ${t * 0.7}L${t / 2} ${t * 0.3}L${t} ${t * 0.7}" fill="none" stroke="${f}" stroke-width="${s}" stroke-linejoin="round"/>`,
  ],
  waves: [
    "Waves",
    (t, f, s) =>
      `<path d="M0 ${t / 2}Q${t / 4} ${t * 0.2} ${t / 2} ${t / 2}T${t} ${t / 2}" fill="none" stroke="${f}" stroke-width="${s}"/>`,
  ],
  triangles: ["Triangles", (t, f) => `<path d="M0 ${t}L${t / 2} 0L${t} ${t}Z" fill="${f}"/>`],
  plus: [
    "Plus signs",
    (t, f, s) =>
      `<path d="M${t / 2} ${t * 0.3}V${t * 0.7}M${t * 0.3} ${t / 2}H${t * 0.7}" stroke="${f}" stroke-width="${s}" stroke-linecap="round"/>`,
  ],
};

export function pattern(o: Opt): string {
  const [w, h] = sizeOf(o.size);
  const t = px(o.tile, "Tile size", 4, 1000);
  const tile = own(TILES, o.kind);
  if (!tile) throw new ToolError("Pick a pattern.");
  const s = Math.max(0.5, Math.min(40, Number(o.stroke) || 4));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><pattern id="p" width="${t}" height="${t}" patternUnits="userSpaceOnUse">${tile[1](t, col(o.fg, "Pattern colour"), s)}</pattern></defs><rect width="100%" height="100%" fill="${col(o.bg, "Background")}"/><rect width="100%" height="100%" fill="url(#p)"/></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "pattern-generator",
  name: "Pattern Generator",
  category: "Images",
  template: "generator",
  image: { name: "pattern", scale: 1 },
  keywords: ["pattern generator", "seamless pattern", "polka dot background", "geometric pattern"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a repeating pattern (dots, grid, stripes, checks, zigzag, waves, triangles or plus signs) in your colours at wallpaper or social sizes. The SVG keeps it sharp at any size.",
  options: {
    defaults: { size: "1920x1080", kind: "dots", tile: 48, fg: "#2b2838", bg: "#f7f2e8", stroke: 6 },
    fields: [
      { key: "size", label: "Size", type: "select", choices: SIZE_PRESETS },
      { key: "kind", label: "Pattern", type: "select", choices: Object.entries(TILES).map(([k, v]) => [k, v[0]]) },
      { key: "tile", label: "Repeat every", type: "number", min: 4, max: 1000, unit: "px" },
      { key: "stroke", label: "Thickness", type: "slider", min: 1, max: 20 },
      { key: "fg", label: "Pattern colour", type: "color" },
      { key: "bg", label: "Background", type: "color" },
    ],
  },
  async run(_, o) {
    return pattern(o);
  },
  examples: [
    {
      name: "polka dots on paper",
      input: null,
      expect: (s) => s.includes('<pattern id="p" width="48"') && s.includes("<circle"),
    },
    {
      name: "edge: every pattern draws",
      input: null,
      expect: () =>
        Object.keys(TILES).every((k) =>
          pattern({ size: "1080x1080", kind: k, tile: 20, fg: "#000", bg: "#fff", stroke: 2 }).includes("url(#p)"),
        ),
    },
    { name: "invalid: a tiny tile", input: null, opts: { tile: 2 }, error: "Tile size must be from 4" },
  ],
};
export default def;
