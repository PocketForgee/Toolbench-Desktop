import type { ToolDef } from "../../core/types";
import { colorOpt, hex } from "../_lib/color";
import { int } from "../_lib/random";
import { svgUrl } from "../_lib/svg";

type Opt = { color: string; frequency: number; octaves: number; opacity: number; tile: number };

const def: ToolDef<null, string, Opt> = {
  id: "css-noise-generator",
  name: "CSS Noise Generator",
  category: "Design",
  template: "generator",
  keywords: ["noise texture", "grain", "css noise", "film grain", "svg turbulence", "background texture"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A grain texture as pure CSS: an SVG feTurbulence filter inlined as a background image, so there's no image file to host. Tune how fine, how rough and how strong it is.",
  options: {
    defaults: { color: "#f7f2e8", frequency: 80, octaves: 3, opacity: 25, tile: 200 },
    fields: [
      { key: "color", label: "Background", type: "color" },
      { key: "frequency", label: "Grain size", type: "slider", min: 20, max: 150, ends: ["Coarse", "Fine"] },
      { key: "octaves", label: "Roughness", type: "slider", min: 1, max: 6 },
      { key: "opacity", label: "Strength", type: "slider", min: 1, max: 100 },
      { key: "tile", label: "Tile size", type: "slider", min: 50, max: 400, step: 10 },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color, "background color");
    const t = int(o.tile, 10, 2000, 200);
    // Grey noise (saturation 0) so it tints any background evenly.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${t}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${int(o.frequency, 1, 400, 80) / 100}" numOctaves="${int(o.octaves, 1, 10, 3)}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity="${int(o.opacity, 0, 100, 25) / 100}"/></svg>`;
    return [".noise {", `  background-color: ${hex(c)};`, `  background-image: ${svgUrl(svg)};`, "}"].join("\n");
  },
  preview(out) {
    const get = (k: string) => new RegExp(`^  ${k}: (.+);$`, "m").exec(out)?.[1] ?? "";
    return [
      {
        style: {
          backgroundColor: get("background-color"),
          backgroundImage: get("background-image"),
          minHeight: "160px",
        },
      },
    ];
  },
  examples: [
    {
      name: "fine grain on paper",
      input: null,
      expect: (s) =>
        s.startsWith(
          ".noise {\n  background-color: #f7f2e8;\n  background-image: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'",
        ) &&
        s.includes("baseFrequency='0.8' numOctaves='3'") &&
        s.includes("filter='url(%23n)' opacity='0.25'"),
    },
    {
      name: "edge: strongest, roughest, smallest tile",
      input: null,
      opts: { frequency: 150, octaves: 6, opacity: 100, tile: 50 },
      expect: (s) =>
        s.includes("width='50'") && s.includes("baseFrequency='1.5' numOctaves='6'") && s.includes("opacity='1'"),
    },
    { name: "invalid: no background", input: null, opts: { color: "" }, error: "background color" },
  ],
};
export default def;
