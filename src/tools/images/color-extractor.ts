import { nearestName, parseColor, toHsl } from "../_lib/color";
import { imageTool, perFile } from "../_lib/imagetool";

type Opt = { colors: number };

/** "rrggbb share" lines from the engine as hex, RGB, HSL, a colour name and the share of the picture. */
export function describeColors(text: string): string {
  const files = perFile(text);
  return files
    .map(([name, lines]) => {
      const rows = lines.map((l) => {
        const [h = "000000", share = "0"] = l.split(" ");
        const c = parseColor(`#${h}`);
        const { h: hh, s, l: ll } = toHsl(c);
        return `#${h.toUpperCase()}  ${(Number(share) * 100).toFixed(1).padStart(5)}%  rgb(${c.r}, ${c.g}, ${c.b})  hsl(${Math.round(hh)} ${Math.round(s)}% ${Math.round(ll)}%)  ${nearestName(c)}`;
      });
      return (files.length > 1 ? `${name}\n` : "") + rows.join("\n");
    })
    .join("\n\n");
}

export default imageTool<Opt>({
  id: "color-extractor",
  name: "Color Extractor",
  keywords: ["colors in image", "dominant color of photo", "get hex from picture", "extract colours"],
  about:
    "Find the main colours of a photo, most common first, with how much of the picture each covers, as HEX, RGB, HSL and a name. A swatch strip is saved too.",
  suffix: "",
  options: {
    defaults: { colors: 6 },
    fields: [
      {
        key: "colors",
        label: "How many colours",
        type: "chips",
        choices: [
          [3, "3"],
          [5, "5"],
          [6, "6"],
          [8, "8"],
          [12, "12"],
        ],
      },
    ],
  },
  job: { tool: "image-info", opts: (o) => ({ mode: "palette", colors: o.colors }), text: describeColors },
  checks: [
    "a 3:1 red and blue picture gives red first at about 75% (engine test palette_finds_the_two_colours)",
    "edge: transparent pixels are left out of the count (engine test)",
    "invalid: a fully see-through picture says it has no colours (engine test)",
  ],
});
