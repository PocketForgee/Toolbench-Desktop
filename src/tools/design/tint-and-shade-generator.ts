import type { ToolDef } from "../../core/types";
import { colorOpt, hex, mix, parseColor, swatch } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { color: string; steps: number; space: "srgb" | "oklab" };

const def: ToolDef<null, string, Opt> = {
  id: "tint-and-shade-generator",
  name: "Tint & Shade Generator",
  category: "Design",
  template: "generator",
  keywords: [
    "tints and shades",
    "lighter darker color",
    "color shades",
    "tint generator",
    "shade generator",
    "color steps",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Lighter tints (mixed with white) and darker shades (mixed with black) of a color in even steps. Classic mixes in plain sRGB like most design tools; perceptual mixes in OKLab for steps that look even.",
  options: {
    defaults: { color: "#3b82f6", steps: 5, space: "srgb" },
    fields: [
      { key: "color", label: "Color", type: "color" },
      { key: "steps", label: "Steps each way", type: "slider", min: 2, max: 10 },
      {
        key: "space",
        label: "Mix",
        type: "segmented",
        choices: [
          ["srgb", "Classic (sRGB)"],
          ["oklab", "Perceptual (OKLab)"],
        ],
      },
    ],
  },
  async run(_, o) {
    const c = { ...colorOpt(o.color), a: 1 };
    const n = int(o.steps, 2, 10, 5);
    const space = o.space === "oklab" ? "oklab" : "srgb";
    const white = parseColor("#fff");
    const black = parseColor("#000");
    const pct = (i: number) => Math.round((100 * i) / (n + 1));
    const tints = Array.from(
      { length: n },
      (_, i) => `Tint ${pct(i + 1)}%   ${hex(mix(c, white, pct(i + 1) / 100, space))}`,
    );
    const shades = Array.from(
      { length: n },
      (_, i) => `Shade ${pct(i + 1)}%  ${hex(mix(c, black, pct(i + 1) / 100, space))}`,
    );
    return [...tints.reverse(), `Base        ${hex(c)}`, ...shades].join("\n");
  },
  preview: (out) => out.split("\n").map((l) => swatch(parseColor(l.split(/\s+/).at(-1)!))),
  examples: [
    {
      name: "five each way of a blue",
      input: null,
      expect: (s) => {
        const l = s.split("\n");
        return (
          l.length === 11 &&
          l[5] === "Base        #3b82f6" &&
          l[4]!.startsWith("Tint 17%") &&
          l[10]!.startsWith("Shade 83%")
        );
      },
    },
    {
      name: "edge: classic sRGB matches simple averaging",
      input: null,
      opts: { color: "#ff0000", steps: 3 },
      expect: (s) => s.includes("Tint 50%   #ff8080") && s.includes("Shade 50%  #800000"),
    },
    {
      name: "edge: perceptual steps differ from classic",
      input: null,
      opts: { color: "#ff0000", steps: 3, space: "oklab" },
      expect: (s) => !s.includes("Shade 50%  #800000"),
    },
    { name: "invalid: bad color", input: null, opts: { color: "redish" }, error: "isn't a color" },
  ],
};
export default def;
