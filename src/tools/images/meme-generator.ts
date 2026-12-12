import { ToolError } from "../../core/types";
import { imageTool, type Op } from "../_lib/imagetool";
import { drawText, FONT_FIELD } from "../_lib/textstamp";

type Opt = { top: string; bottom: string; font: string; size: number; color: string; upper: boolean };

export default imageTool<Opt>({
  id: "meme-generator",
  name: "Meme Generator",
  keywords: ["meme generator", "make a meme", "top and bottom text", "meme maker offline"],
  about:
    "Make a meme from any picture: big outlined text at the top and the bottom, wrapped to the width and sized to the picture. Works with every language and emoji, and nothing leaves your device.",
  suffix: "-meme",
  options: {
    defaults: {
      top: "When the code works",
      bottom: "on the first try",
      font: "heavy",
      size: 9,
      color: "#ffffff",
      upper: true,
    },
    fields: [
      { key: "top", label: "Top text", type: "text" },
      { key: "bottom", label: "Bottom text", type: "text" },
      FONT_FIELD,
      { key: "size", label: "Size", type: "slider", min: 3, max: 20 },
      { key: "color", label: "Colour", type: "color" },
      { key: "upper", label: "CAPITALS", type: "toggle" },
    ],
  },
  async ops(o) {
    if (!String(o.top ?? "").trim() && !String(o.bottom ?? "").trim())
      throw new ToolError("Write a top or a bottom line.");
    const out: Op[] = [];
    for (const [text, anchor] of [
      [o.top, "t"],
      [o.bottom, "b"],
    ] as const) {
      if (!String(text ?? "").trim()) continue;
      const d = await drawText({
        text,
        font: o.font,
        size: o.size,
        color: o.color,
        outline: "#000000",
        upper: o.upper,
        wrap: 0.94,
      });
      out.push({ op: "stamp", png: d.png, anchor, width: Math.min(d.width, 0.98), margin: 0.02 });
    }
    return out;
  },
  checks: [
    "the lines land at the top and the bottom (engine test stamp_lands_in_its_corner_at_its_width)",
    "edge: one line alone is fine (engine)",
    "invalid: no text at all is refused before any work",
  ],
});
