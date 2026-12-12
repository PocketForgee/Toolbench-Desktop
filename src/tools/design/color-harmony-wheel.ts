import type { PreviewBox, ToolDef } from "../../core/types";
import { colorOpt, hex, parseColor, rotate, swatch } from "../_lib/color";

type Opt = { color: string };

const HARMONIES: [string, number[]][] = [
  ["Complementary", [180]],
  ["Split complementary", [150, 210]],
  ["Analogous", [-30, 30]],
  ["Triadic", [120, 240]],
  ["Square", [90, 180, 270]],
  ["Rectangle", [60, 180, 240]],
];

const def: ToolDef<null, string, Opt> = {
  id: "color-harmony-wheel",
  name: "Color Harmony Wheel",
  category: "Design",
  template: "generator",
  keywords: ["color wheel", "color harmony", "complementary", "triadic", "analogous", "split complementary"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Every classic harmony of one color at once: complementary, split, analogous, triadic, square and rectangle, turned on the OKLCH wheel so lightness stays the same.",
  options: { defaults: { color: "#e11d48" }, fields: [{ key: "color", label: "Color", type: "color" }] },
  async run(_, o) {
    const c = colorOpt(o.color);
    const base = hex({ ...c, a: 1 });
    return HARMONIES.map(
      ([name, turns]) => `${name}: ${[base, ...turns.map((d) => hex({ ...rotate(c, d), a: 1 }))].join(", ")}`,
    ).join("\n");
  },
  preview: (out) =>
    out.split("\n").flatMap((line): PreviewBox[] => {
      const [name, list] = line.split(": ") as [string, string];
      return list.split(", ").map((h, i) => swatch(parseColor(h), i === 0 ? name : h));
    }),
  examples: [
    {
      name: "a rose red",
      input: null,
      expect: (s) => {
        const l = s.split("\n");
        return l.length === 6 && l[0]!.startsWith("Complementary: #e11d48, #") && l[4]!.split(", ").length === 4;
      },
    },
    {
      name: "edge: grey has no hue, so every harmony is the same grey",
      input: null,
      opts: { color: "#777777" },
      expect: (s) => s.split("\n")[0] === "Complementary: #777777, #777777",
    },
    { name: "invalid: bad color", input: null, opts: { color: "wheel" }, error: "isn't a color" },
  ],
};
export default def;
