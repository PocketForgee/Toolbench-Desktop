import type { ToolDef } from "../../core/types";
import { col, esc, FONT, px } from "../_lib/graphic";

type Opt = { width: number; height: number; bg: string; fg: string; text: string };

export function placeholder(o: Opt): string {
  const w = px(o.width, "Width", 1, 8000);
  const h = px(o.height, "Height", 1, 8000);
  const label = String(o.text ?? "").trim() || `${w} × ${h}`;
  const size = Math.max(6, Math.min(w / Math.max(4, label.length * 0.62), h / 3));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${col(o.bg, "Background")}"/><text x="50%" y="50%" fill="${col(o.fg, "Text colour")}" font-family="${esc(FONT)}" font-size="${size.toFixed(1)}" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc(label)}</text></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "placeholder-image-generator",
  name: "Placeholder Image Generator",
  category: "Images",
  template: "generator",
  image: { name: "placeholder", scale: 1 },
  keywords: ["placeholder image", "dummy image", "image of any size", "mockup placeholder"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a plain placeholder picture of any size with its dimensions (or your own words) in the middle, for mockups, layouts and tests. Save it as PNG or SVG.",
  options: {
    defaults: { width: 1200, height: 630, bg: "#d9d6ce", fg: "#5b5866", text: "" },
    fields: [
      { key: "width", label: "Width", type: "number", min: 1, max: 8000, unit: "px" },
      { key: "height", label: "Height", type: "number", min: 1, max: 8000, unit: "px" },
      { key: "bg", label: "Background", type: "color" },
      { key: "fg", label: "Text colour", type: "color" },
      { key: "text", label: "Text (empty: the size)", type: "text", placeholder: "1200 × 630" },
    ],
  },
  async run(_, o) {
    return placeholder(o);
  },
  examples: [
    {
      name: "the size in the middle",
      input: null,
      expect: (s) => s.includes('width="1200" height="630"') && s.includes(">1200 × 630</text>"),
    },
    {
      name: "edge: own text is escaped",
      input: null,
      opts: { text: "Hero <img>" },
      expect: (s) => s.includes(">Hero &lt;img&gt;</text>"),
    },
    { name: "invalid: zero width", input: null, opts: { width: 0 }, error: "Width must be from 1" },
  ],
};
export default def;
