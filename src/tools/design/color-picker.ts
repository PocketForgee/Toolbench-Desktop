import type { ToolDef } from "../../core/types";
import {
  colorOpt,
  contrast,
  hex,
  hslText,
  inkOn,
  nearestName,
  NAMED,
  oklchText,
  parseColor,
  ratio,
  rgbText,
} from "../_lib/color";

type Opt = { color: string };

const def: ToolDef<null, string, Opt> = {
  id: "color-picker",
  name: "Color Picker",
  category: "Design",
  template: "generator",
  keywords: ["color picker", "hex to rgb", "rgb to hex", "hsl", "oklch", "color code", "css color"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Pick a color or paste any CSS color (hex, rgb, hsl, oklch or a name) and get it in every format, its nearest named color and how it reads on white and black.",
  options: { defaults: { color: "#3b82f6" }, fields: [{ key: "color", label: "Color", type: "color" }] },
  async run(_, o) {
    const c = colorOpt(o.color);
    const name = nearestName(c);
    const exact = hex(parseColor(NAMED.get(name)!)) === hex({ ...c, a: 1 });
    const white = parseColor("white");
    const black = parseColor("black");
    return [
      `HEX    ${hex(c)}`,
      `RGB    ${rgbText(c)}`,
      `HSL    ${hslText(c)}`,
      `OKLCH  ${oklchText(c)}`,
      `Name   ${exact ? name : `close to ${name}`}`,
      `On white ${ratio(contrast(c, white))}, on black ${ratio(contrast(c, black))}`,
    ].join("\n");
  },
  preview(_, o) {
    const c = parseColor(o.color);
    return [{ style: { background: hex(c), color: hex(inkOn(c)), fontSize: "28px" }, text: "Aa", label: hex(c) }];
  },
  examples: [
    {
      name: "a blue",
      input: null,
      expect: (s) =>
        /^HEX {4}#3b82f6\nRGB {4}rgb\(59 130 246\)\nHSL {4}hsl\(217 91% 60%\)\nOKLCH {2}oklch\(62\.3\d?% 0\.188\d? 259\.8\d?\)\nName {3}close to dodgerblue\nOn white 3\.67:1, on black 5\.70:1$/.test(
          s,
        ),
    },
    {
      name: "edge: a name and a see-through hsl",
      input: null,
      opts: { color: "hsl(180deg 100% 25% / 50%)" },
      expect: (s) => s.startsWith("HEX    #00808080\nRGB    rgb(0 128 128 / 0.5)") && s.includes("Name   teal"),
    },
    { name: "invalid: not a color", input: null, opts: { color: "bluish" }, error: "isn't a color" },
  ],
};
export default def;
