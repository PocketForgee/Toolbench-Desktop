import { inkOn } from "../_lib/graphic";
import { imageTool, pct } from "../_lib/imagetool";
import { ANCHOR_FIELD, drawText, FONT_FIELD } from "../_lib/textstamp";

type Opt = {
  text: string;
  font: string;
  size: number;
  color: string;
  style: "plain" | "outline" | "box";
  anchor: string;
  margin: number;
  opacity: number;
  angle: number;
};

export default imageTool<Opt>({
  id: "add-text-to-image",
  name: "Add Text to Image",
  keywords: ["add text to photo", "write on picture", "text on image", "put words on a photo"],
  about:
    "Write text on your photos: pick the font, size, colour, an outline or a box behind it so it reads on any background, where it sits and how see-through it is. Every language and emoji works. The same text goes on every photo you pick, sized to each one.",
  suffix: "-text",
  options: {
    defaults: {
      text: "Summer 2026",
      font: "sans",
      size: 7,
      color: "#ffffff",
      style: "outline",
      anchor: "b",
      margin: 4,
      opacity: 100,
      angle: 0,
    },
    fields: [
      { key: "text", label: "Text", type: "text", multiline: true },
      FONT_FIELD,
      { key: "size", label: "Size", type: "slider", min: 1, max: 30 },
      { key: "color", label: "Colour", type: "color" },
      {
        key: "style",
        label: "So it reads",
        type: "segmented",
        choices: [
          ["plain", "Plain"],
          ["outline", "Outline"],
          ["box", "Box behind"],
        ],
      },
      ANCHOR_FIELD,
      { key: "margin", label: "Gap to the edge", type: "slider", min: 0, max: 20 },
      { key: "opacity", label: "Opacity", type: "slider", min: 5, max: 100 },
      { key: "angle", label: "Tilt", type: "slider", min: -45, max: 45 },
    ],
  },
  async ops(o) {
    // Light text gets a dark outline or box, and dark text a light one.
    const light = inkOn(o.color) !== "#ffffff";
    const d = await drawText({
      text: o.text,
      font: o.font,
      size: o.size,
      color: o.color,
      outline: o.style === "outline" ? (light ? "#000000" : "#ffffff") : "",
      box: o.style === "box" ? (light ? "#000000aa" : "#ffffffcc") : "",
      angle: o.angle,
    });
    return [
      {
        op: "stamp",
        png: d.png,
        anchor: o.anchor,
        width: d.width,
        margin: pct(o.margin, 4),
        opacity: pct(o.opacity, 100),
      },
    ];
  },
  checks: [
    "the text lands in its corner at its share of the width (engine test stamp_lands_in_its_corner_at_its_width)",
    "edge: opacity fades it evenly (engine test)",
    "invalid: a damaged overlay is refused (engine test)",
  ],
});
