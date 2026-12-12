import { ToolError, type ToolDef } from "../../core/types";
import { col, esc, FONT, inkOn } from "../_lib/graphic";

type Opt = { text: string; shape: "circle" | "rounded" | "square"; bg: string; fg: string };

export function letterIcon(o: Opt): string {
  const t = [...String(o.text ?? "").trim()].slice(0, 2).join("");
  if (!t) throw new ToolError("Type a letter, two letters or an emoji.");
  const bg = col(o.bg, "Background");
  const fg = String(o.fg ?? "").trim() ? col(o.fg, "Letter colour") : inkOn(bg);
  const shape =
    o.shape === "circle"
      ? `<circle cx="256" cy="256" r="256" fill="${bg}"/>`
      : `<rect width="512" height="512" rx="${o.shape === "rounded" ? 112 : 0}" fill="${bg}"/>`;
  const emoji = /\p{Extended_Pictographic}/u.test(t);
  const size = emoji ? 330 : [...t].length > 1 ? 250 : 320;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${shape}<text x="256" y="${emoji ? 270 : 262}" fill="${fg}" font-family="${esc(FONT)}" font-size="${size}" font-weight="800" text-anchor="middle" dominant-baseline="central">${esc(t)}</text></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "letter-emoji-favicon",
  name: "Letter / Emoji Favicon",
  category: "Images",
  template: "generator",
  image: { name: "favicon", scale: 1 },
  keywords: ["letter favicon", "emoji favicon", "initial icon", "text favicon"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a favicon or app icon from a letter, two initials or an emoji on a coloured circle or square. Save the 512 px PNG, then run it through Favicon Generator for every size, or use the SVG as a favicon directly.",
  options: {
    defaults: { text: "U", shape: "rounded", bg: "#2b2838", fg: "" },
    fields: [
      { key: "text", label: "Letter or emoji", type: "text", placeholder: "A, AB or 🚀" },
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["circle", "Circle"],
          ["rounded", "Rounded"],
          ["square", "Square"],
        ],
      },
      { key: "bg", label: "Background", type: "color" },
      { key: "fg", label: "Letter colour (empty: automatic)", type: "text", placeholder: "#ffffff" },
    ],
  },
  async run(_, o) {
    return letterIcon(o);
  },
  examples: [
    {
      name: "a white U on dark ink",
      input: null,
      expect: (s) => s.includes('rx="112"') && s.includes('fill="#ffffff"') && s.includes(">U</text>"),
    },
    {
      name: "edge: an emoji on a circle",
      input: null,
      opts: { text: "🚀", shape: "circle" },
      expect: (s) => s.includes("<circle") && s.includes(">🚀</text>"),
    },
    { name: "invalid: nothing typed", input: null, opts: { text: "  " }, error: "Type a letter" },
  ],
};
export default def;
