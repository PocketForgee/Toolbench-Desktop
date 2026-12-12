import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { kind: "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia"; format: OutFormat };

export default imageTool<Opt>({
  id: "color-blindness-simulator",
  name: "Color Blindness Simulator",
  keywords: ["color blindness simulator", "colour blind view", "deuteranopia", "protanopia"],
  about:
    "See a picture as people with colour blindness do (Machado 2009 model): red-blind, green-blind, blue-blind or no colour.",
  suffix: "-cvd",
  options: {
    defaults: { kind: "deuteranopia", format: "same" },
    fields: [
      {
        key: "kind",
        label: "Type",
        type: "select",
        choices: [
          ["deuteranopia", "Green-blind (deuteranopia, most common)"],
          ["protanopia", "Red-blind (protanopia)"],
          ["tritanopia", "Blue-blind (tritanopia)"],
          ["achromatopsia", "No colour (achromatopsia)"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "colorBlind", kind: o.kind }],
});
