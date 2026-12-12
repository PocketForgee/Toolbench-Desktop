import type { ToolDef } from "../../core/types";
import { colorOpt, fromOklch, hex, parseColor, rotate, swatch, toOklch, type RGB } from "../_lib/color";
import { int, randomIndex } from "../_lib/random";

type Scheme = "analogous" | "complementary" | "split" | "triadic" | "tetradic" | "monochrome" | "random";
type Opt = { base: string; scheme: Scheme; count: number };

export function palette(base: RGB, scheme: Scheme, count: number): RGB[] {
  const turns = (...deg: number[]) => [base, ...deg.map((d) => rotate(base, d))];
  const o = toOklch(base);
  switch (scheme) {
    case "complementary":
      return turns(180);
    case "split":
      return turns(150, 210);
    case "triadic":
      return turns(120, 240);
    case "tetradic":
      return turns(90, 180, 270);
    case "monochrome":
      // Even lightness steps from dark to light, same hue and chroma.
      return Array.from({ length: count }, (_, i) => fromOklch(0.25 + (0.7 * i) / Math.max(1, count - 1), o.c, o.h));
    case "random": {
      const start = randomIndex(360);
      return Array.from({ length: count }, (_, i) =>
        fromOklch(
          0.55 + randomIndex(35) / 100,
          0.08 + randomIndex(10) / 100,
          (start + (i * 360) / count + randomIndex(30)) % 360,
        ),
      );
    }
    default: {
      const span = 30;
      return Array.from({ length: count }, (_, i) => rotate(base, (i - (count - 1) / 2) * span));
    }
  }
}

const def: ToolDef<null, string, Opt> = {
  id: "palette-generator",
  name: "Palette Generator",
  category: "Design",
  template: "generator",
  keywords: ["color palette", "color scheme", "complementary colors", "triadic", "random palette", "css variables"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Makes a color palette from one color: analogous, complementary, split, triadic, tetradic or monochrome, turned on the OKLCH wheel so the colors look equally bright. Random gives a fresh set each time.",
  options: {
    defaults: { base: "#3b82f6", scheme: "analogous", count: 5 },
    fields: [
      { key: "base", label: "Start from", type: "color", when: (o) => o.scheme !== "random" },
      {
        key: "scheme",
        label: "Scheme",
        type: "select",
        choices: [
          ["analogous", "Analogous (neighbours)"],
          ["complementary", "Complementary (opposite)"],
          ["split", "Split complementary"],
          ["triadic", "Triadic (three apart)"],
          ["tetradic", "Tetradic (four apart)"],
          ["monochrome", "Monochrome (one hue)"],
          ["random", "Random"],
        ],
      },
      {
        key: "count",
        label: "Colors",
        type: "slider",
        min: 3,
        max: 10,
        when: (o) => o.scheme === "analogous" || o.scheme === "monochrome" || o.scheme === "random",
      },
    ],
  },
  async run(_, o) {
    const scheme: Scheme = [
      "analogous",
      "complementary",
      "split",
      "triadic",
      "tetradic",
      "monochrome",
      "random",
    ].includes(o.scheme)
      ? o.scheme
      : "analogous";
    const base = scheme === "random" ? parseColor("#808080") : colorOpt(o.base, "start color");
    const list = palette(base, scheme, int(o.count, 3, 10, 5)).map(hex);
    return [...list, "", ":root {", ...list.map((h, i) => `  --color-${i + 1}: ${h};`), "}"].join("\n");
  },
  preview: (out) =>
    out
      .split("\n")
      .filter((l) => l.startsWith("#"))
      .map((h) => swatch(parseColor(h))),
  examples: [
    {
      name: "five neighbours of a blue",
      input: null,
      expect: (s) => {
        const hexes = s.split("\n").filter((l) => l.startsWith("#"));
        return hexes.length === 5 && hexes[2] === "#3b82f6" && s.includes("  --color-5: ");
      },
    },
    {
      name: "edge: complementary keeps the base first",
      input: null,
      opts: { scheme: "complementary" },
      expect: (s) => s.startsWith("#3b82f6\n#") && s.split("\n").filter((l) => l.startsWith("#")).length === 2,
    },
    {
      name: "edge: random gives the asked count",
      input: null,
      opts: { scheme: "random", count: 7, base: "" },
      expect: (s) => s.split("\n").filter((l) => /^#[0-9a-f]{6}$/.test(l)).length === 7,
    },
    { name: "invalid: no start color", input: null, opts: { base: " " }, error: "start color" },
  ],
};
export default def;
