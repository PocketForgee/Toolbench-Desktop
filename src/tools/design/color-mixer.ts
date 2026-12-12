import type { ToolDef } from "../../core/types";
import { colorOpt, hex, hslText, mix, oklchText, parseColor, rgbText, swatch } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { a: string; b: string; amount: number; space: "oklab" | "srgb" };

const def: ToolDef<null, string, Opt> = {
  id: "color-mixer",
  name: "Color Mixer",
  category: "Design",
  template: "generator",
  keywords: ["color mixer", "mix colors", "blend colors", "color-mix", "average color", "midpoint color"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Blends two colors by any amount and gives the result in every format, plus the CSS color-mix() that browsers compute the same way.",
  options: {
    defaults: { a: "#ff7a59", b: "#3b82f6", amount: 50, space: "oklab" },
    fields: [
      { key: "a", label: "First color", type: "color" },
      { key: "b", label: "Second color", type: "color" },
      { key: "amount", label: "Amount of the second", type: "slider", min: 0, max: 100, ends: ["0%", "100%"] },
      {
        key: "space",
        label: "Blend",
        type: "segmented",
        choices: [
          ["oklab", "Perceptual (OKLab)"],
          ["srgb", "sRGB"],
        ],
      },
    ],
  },
  async run(_, o) {
    const a = colorOpt(o.a, "first color");
    const b = colorOpt(o.b, "second color");
    const t = int(o.amount, 0, 100, 50);
    const space = o.space === "srgb" ? "srgb" : "oklab";
    const m = mix(a, b, t / 100, space);
    return [
      `HEX    ${hex(m)}`,
      `RGB    ${rgbText(m)}`,
      `HSL    ${hslText(m)}`,
      `OKLCH  ${oklchText(m)}`,
      "",
      `CSS    color-mix(in ${space}, ${hex(a)}, ${hex(b)} ${t}%)`,
    ].join("\n");
  },
  preview: (out, o) => [
    swatch(parseColor(o.a)),
    swatch(parseColor(out.slice(7, out.indexOf("\n")))),
    swatch(parseColor(o.b)),
  ],
  examples: [
    {
      name: "coral and blue, half and half",
      input: null,
      expect: (s) => /^HEX {4}#[0-9a-f]{6}\n/.test(s) && s.endsWith("CSS    color-mix(in oklab, #ff7a59, #3b82f6 50%)"),
    },
    {
      name: "edge: sRGB midpoint of black and white",
      input: null,
      opts: { a: "black", b: "white", space: "srgb" },
      expect: (s) => s.startsWith("HEX    #808080"),
    },
    {
      name: "edge: 0% gives the first color",
      input: null,
      opts: { amount: 0 },
      expect: (s) => s.startsWith("HEX    #ff7a59"),
    },
    { name: "invalid: missing second color", input: null, opts: { b: "" }, error: "second color" },
  ],
};
export default def;
