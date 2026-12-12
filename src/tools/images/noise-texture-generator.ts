import type { ToolDef } from "../../core/types";
import { col, px } from "../_lib/graphic";

type Opt = {
  size: number;
  kind: "fractalNoise" | "turbulence";
  scale: number;
  detail: number;
  color: string;
  amount: number;
  seed: number;
};

export function noise(o: Opt): string {
  const s = px(o.size, "Size", 16, 4096);
  const freq = (Math.max(1, Math.min(100, Number(o.scale) || 50)) / 100) * 1.2;
  const oct = Math.max(1, Math.min(8, Math.round(Number(o.detail) || 4)));
  const a = Math.max(0, Math.min(100, Number(o.amount) || 0)) / 100;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="${o.kind === "turbulence" ? "turbulence" : "fractalNoise"}" baseFrequency="${freq.toFixed(3)}" numOctaves="${oct}" seed="${Math.round(Number(o.seed) || 1)}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="${a.toFixed(2)}"/></feComponentTransfer></filter><rect width="100%" height="100%" fill="${col(o.color, "Base colour")}"/><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "noise-texture-generator",
  name: "Noise Texture Generator",
  category: "Images",
  template: "generator",
  image: { name: "noise", scale: 1 },
  keywords: ["noise texture", "grain texture png", "perlin noise image", "paper texture"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a square noise or grain texture that tiles seamlessly, for backgrounds, game textures and adding grain to designs. Fine scale gives film grain; coarse scale gives clouds and marble.",
  options: {
    defaults: { size: 512, kind: "fractalNoise", scale: 60, detail: 4, color: "#f7f2e8", amount: 35, seed: 1 },
    fields: [
      {
        key: "size",
        label: "Size",
        type: "chips",
        choices: [
          [128, "128"],
          [256, "256"],
          [512, "512"],
          [1024, "1024"],
          [2048, "2048"],
        ],
      },
      {
        key: "kind",
        label: "Kind",
        type: "segmented",
        choices: [
          ["fractalNoise", "Grain and clouds"],
          ["turbulence", "Marble"],
        ],
      },
      { key: "scale", label: "Scale", type: "slider", min: 1, max: 100, ends: ["Coarse", "Fine"] },
      { key: "detail", label: "Detail", type: "slider", min: 1, max: 8 },
      { key: "amount", label: "Strength", type: "slider", min: 0, max: 100 },
      { key: "color", label: "Base colour", type: "color" },
      { key: "seed", label: "Variation", type: "number", min: 1, max: 9999 },
    ],
  },
  async run(_, o) {
    return noise(o);
  },
  examples: [
    {
      name: "fine grain that tiles",
      input: null,
      expect: (s) => s.includes('stitchTiles="stitch"') && s.includes('baseFrequency="0.720"'),
    },
    {
      name: "edge: marble",
      input: null,
      opts: { kind: "turbulence", detail: 8 },
      expect: (s) => s.includes('type="turbulence"') && s.includes('numOctaves="8"'),
    },
    { name: "invalid: too small", input: null, opts: { size: 4 }, error: "Size must be from 16" },
  ],
};
export default def;
