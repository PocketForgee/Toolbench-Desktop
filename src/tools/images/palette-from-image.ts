import { imageTool, perFile } from "../_lib/imagetool";

type Opt = { colors: number; as: "css" | "tailwind" | "json" | "list" };

/** The palette as code to paste: CSS variables, a Tailwind colours block, JSON or plain hex. */
export function paletteCode(text: string, as: Opt["as"]): string {
  return perFile(text)
    .map(([name, lines]) => {
      const hex = lines.map((l) => `#${(l.split(" ")[0] ?? "").toLowerCase()}`);
      const head = perFile(text).length > 1 ? `/* ${name} */\n` : "";
      switch (as) {
        case "tailwind":
          return `${head}colors: {\n${hex.map((h, i) => `  palette${i + 1}: "${h}",`).join("\n")}\n}`;
        case "json":
          return head + JSON.stringify(hex, null, 2);
        case "list":
          return head + hex.join("\n");
        default:
          return `${head}:root {\n${hex.map((h, i) => `  --palette-${i + 1}: ${h};`).join("\n")}\n}`;
      }
    })
    .join("\n\n");
}

export default imageTool<Opt>({
  id: "palette-from-image",
  name: "Palette from Image",
  keywords: ["palette from photo", "color scheme from image", "css colors from picture", "moodboard palette"],
  about:
    "Make a colour palette from a photo: its main colours as a swatch strip and as code to paste: CSS variables, Tailwind colours, JSON or plain hex.",
  suffix: "",
  options: {
    defaults: { colors: 5, as: "css" },
    fields: [
      {
        key: "colors",
        label: "Colours",
        type: "chips",
        choices: [
          [3, "3"],
          [4, "4"],
          [5, "5"],
          [6, "6"],
          [8, "8"],
          [10, "10"],
        ],
      },
      {
        key: "as",
        label: "Code",
        type: "segmented",
        choices: [
          ["css", "CSS"],
          ["tailwind", "Tailwind"],
          ["json", "JSON"],
          ["list", "Hex"],
        ],
      },
    ],
  },
  job: {
    tool: "image-info",
    opts: (o) => ({ mode: "palette", colors: o.colors }),
    text: (t, o) => paletteCode(t, o.as),
  },
  checks: [
    "the strip has one swatch per colour and re-decodes (engine test palette_finds_the_two_colours)",
    "edge: near-identical colours are merged into one (engine test)",
    "invalid: a fully see-through picture says it has no colours (engine test)",
  ],
});
