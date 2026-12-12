import type { PreviewBox, ToolDef } from "../../core/types";
import { fromHsl, hex, hslText, nearestName, rgbText, swatch } from "../_lib/color";
import { num } from "../_lib/calc";
import { randomIndex } from "../_lib/random";

type Opt = { n: number; mood: string };

const MOODS: Record<string, [string, [number, number], [number, number]]> = {
  any: ["Any", [0, 100], [0, 100]],
  vivid: ["Vivid", [80, 100], [45, 58]],
  pastel: ["Pastel", [55, 85], [80, 90]],
  muted: ["Muted", [15, 40], [40, 70]],
  dark: ["Dark", [30, 80], [12, 28]],
};
const pick = ([a, b]: [number, number]) => a + randomIndex(b - a + 1);

// Hue is drawn uniformly; saturation and lightness from each mood's range. Each line: hex, rgb, hsl and nearest name.
const def: ToolDef<null, string, Opt> = {
  id: "random-color-generator",
  name: "Random Color Generator",
  category: "Utilities",
  template: "generator",
  keywords: [
    "random color",
    "random colour generator",
    "color picker random",
    "random hex color",
    "pastel colors",
    "color inspiration",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Random colours, any or vivid, pastel, muted or dark, as hex, RGB and HSL with the nearest colour name. Tap a swatch to copy it.",
  options: {
    defaults: { n: 6, mood: "any" },
    fields: [
      { key: "n", label: "How many", type: "number", min: 1, max: 50, step: 1 },
      { key: "mood", label: "Kind", type: "segmented", choices: Object.entries(MOODS).map(([k, v]) => [k, v[0]]) },
    ],
  },
  async run(_, o) {
    const [, s, l] = Object.hasOwn(MOODS, o.mood) ? MOODS[o.mood]! : MOODS.any!;
    const n = num(o.n, "How many", 1, 50);
    return Array.from({ length: n }, () => {
      const c = fromHsl(randomIndex(360), pick(s), pick(l));
      const r = { r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b), a: 1 };
      return `${hex(r)}  ${rgbText(r)}  ${hslText(r)}  ${nearestName(r)}`;
    }).join("\n");
  },
  preview(out): PreviewBox[] {
    return out.split("\n").map((l) => {
      const h = l.slice(0, 7);
      return {
        ...swatch({
          r: parseInt(h.slice(1, 3), 16),
          g: parseInt(h.slice(3, 5), 16),
          b: parseInt(h.slice(5, 7), 16),
          a: 1,
        }),
        copy: h,
      };
    });
  },
  examples: [
    {
      name: "six colours, each with hex, rgb and hsl",
      input: null,
      expect: (s) =>
        s.split("\n").length === 6 &&
        s.split("\n").every((l) => /^#[0-9a-f]{6} {2}rgb\(\d+ \d+ \d+\) {2}hsl\(/.test(l)),
    },
    {
      name: "pastels are light",
      input: null,
      opts: { mood: "pastel", n: 10 },
      expect: (s) => s.split("\n").every((l) => +/hsl\(\d+ \d+% (\d+)%/.exec(l)![1]! >= 78),
    },
    { name: "edge: one colour", input: null, opts: { n: 1 }, expect: (s) => !s.includes("\n") },
    { name: "invalid: none", input: null, opts: { n: 0 }, error: "How many" },
  ],
};
export default def;
