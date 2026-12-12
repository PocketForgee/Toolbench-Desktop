import { ToolError, type ToolDef } from "../../core/types";
import { col, seeded, SIZE_PRESETS, sizeOf } from "../_lib/graphic";

type Opt = { size: string; colors: string; seed: number; blur: number };

export function mesh(o: Opt): string {
  const [w, h] = sizeOf(o.size);
  const list = String(o.colors ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((c, i) => col(c, `Colour ${i + 1}`));
  if (list.length < 2) throw new ToolError("Give at least two colours.");
  const rnd = seeded(Number(o.seed));
  const r = Math.max(w, h);
  const blobs = list
    .slice(1)
    .concat(list.slice(1))
    .map((c) => {
      const cx = (rnd() * w).toFixed(0);
      const cy = (rnd() * h).toFixed(0);
      const rr = (r * (0.25 + rnd() * 0.3)).toFixed(0);
      return `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="${c}" fill-opacity="${(0.55 + rnd() * 0.4).toFixed(2)}"/>`;
    })
    .join("");
  const blur = ((Math.max(5, Math.min(60, Number(o.blur) || 30)) / 100) * r).toFixed(0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur}"/></filter><clipPath id="c"><rect width="${w}" height="${h}"/></clipPath></defs><rect width="100%" height="100%" fill="${list[0]}"/><g clip-path="url(#c)"><g filter="url(#b)">${blobs}</g></g></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "mesh-gradient-generator",
  name: "Mesh Gradient Generator",
  category: "Images",
  template: "generator",
  image: { name: "mesh-gradient", scale: 1 },
  keywords: ["mesh gradient", "blurry gradient background", "aurora gradient", "soft colour blobs"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a soft, blended mesh-style gradient from your colours: the first is the base, the rest drift over it as blurred light. The same seed always gives the same picture; change it for a new arrangement.",
  options: {
    defaults: { size: "1920x1080", colors: "#fdf0e0 #f4a6a6 #a7c7e7 #c3b1e1", seed: 7, blur: 30 },
    fields: [
      { key: "size", label: "Size", type: "select", choices: SIZE_PRESETS },
      { key: "colors", label: "Colours (base first)", type: "text", placeholder: "#fdf0e0 #f4a6a6 #a7c7e7" },
      { key: "seed", label: "Arrangement", type: "number", min: 1, max: 99999 },
      { key: "blur", label: "Softness", type: "slider", min: 5, max: 60 },
    ],
  },
  async run(_, o) {
    return mesh(o);
  },
  examples: [
    {
      name: "four colours, base first",
      input: null,
      expect: (s) => s.includes('fill="#fdf0e0"') && (s.match(/<circle/g) ?? []).length === 6,
    },
    {
      name: "edge: the same seed gives the same picture",
      input: null,
      opts: { seed: 42 },
      expect: (s) => s === mesh({ size: "1920x1080", colors: "#fdf0e0 #f4a6a6 #a7c7e7 #c3b1e1", seed: 42, blur: 30 }),
    },
    { name: "invalid: one colour", input: null, opts: { colors: "#ffffff" }, error: "at least two" },
  ],
};
export default def;
