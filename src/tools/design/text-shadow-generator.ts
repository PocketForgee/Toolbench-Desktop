import type { ToolDef } from "../../core/types";
import { colorOpt, hex, parseColor, rgbText } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { preset: string; x: number; y: number; blur: number; color: string; text: string };

const def: ToolDef<null, string, Opt> = {
  id: "text-shadow-generator",
  name: "Text Shadow Generator",
  category: "Design",
  template: "generator",
  keywords: ["text-shadow", "css text shadow", "outline text", "glow text", "3d text", "long shadow"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Writes CSS text-shadow: your own offset and blur, or a soft, hard, outline, glow, long or embossed style.",
  options: {
    defaults: { preset: "custom", x: 2, y: 2, blur: 4, color: "rgb(0 0 0 / 40%)", text: "#2b2838" },
    fields: [
      {
        key: "preset",
        label: "Style",
        type: "select",
        choices: [
          ["custom", "My own values"],
          ["soft", "Soft"],
          ["hard", "Hard offset"],
          ["outline", "Outline"],
          ["glow", "Glow"],
          ["long", "Long shadow"],
          ["emboss", "Embossed"],
        ],
      },
      { key: "x", label: "Across", type: "slider", min: -20, max: 20, when: (o) => o.preset === "custom" },
      { key: "y", label: "Down", type: "slider", min: -20, max: 20, when: (o) => o.preset === "custom" },
      { key: "blur", label: "Blur", type: "slider", min: 0, max: 40, when: (o) => o.preset === "custom" },
      { key: "color", label: "Shadow color", type: "color", when: (o) => o.preset !== "soft" && o.preset !== "emboss" },
      { key: "text", label: "Text color (preview)", type: "color" },
    ],
  },
  async run(_, o) {
    const c = rgbText(colorOpt(o.color, "shadow color"));
    const px = (v: number) => (v === 0 ? "0" : `${v}px`);
    let parts: string[];
    switch (o.preset) {
      case "soft":
        parts = ["0 2px 4px rgb(0 0 0 / 0.3)"];
        break;
      case "hard":
        parts = [`3px 3px 0 ${c}`];
        break;
      case "outline":
        parts = ["-1px -1px", "1px -1px", "-1px 1px", "1px 1px"].map((d) => `${d} 0 ${c}`);
        break;
      case "glow":
        parts = [`0 0 4px ${c}`, `0 0 12px ${c}`];
        break;
      case "long":
        parts = Array.from({ length: 8 }, (_, i) => `${i + 1}px ${i + 1}px 0 ${c}`);
        break;
      case "emboss":
        parts = ["-1px -1px 0 rgb(255 255 255 / 0.6)", "1px 1px 0 rgb(0 0 0 / 0.3)"];
        break;
      default:
        parts = [`${px(int(o.x, -200, 200, 2))} ${px(int(o.y, -200, 200, 2))} ${px(int(o.blur, 0, 200, 4))} ${c}`];
    }
    return `text-shadow: ${parts.join(", ")};`;
  },
  preview: (out, o) => [
    {
      style: {
        background: "#f7f2e8",
        color: hex(parseColor(o.text)),
        fontSize: "40px",
        fontWeight: "800",
        textShadow: out.replace(/^text-shadow: |;$/g, ""),
      },
      text: "Shadow",
    },
  ],
  examples: [
    { name: "a gentle drop shadow", input: null, expect: "text-shadow: 2px 2px 4px rgb(0 0 0 / 0.4);" },
    {
      name: "edge: outline in a named color",
      input: null,
      opts: { preset: "outline", color: "white" },
      expect:
        "text-shadow: -1px -1px 0 rgb(255 255 255), 1px -1px 0 rgb(255 255 255), -1px 1px 0 rgb(255 255 255), 1px 1px 0 rgb(255 255 255);",
    },
    {
      name: "edge: long shadow has eight steps",
      input: null,
      opts: { preset: "long" },
      expect: (s) => s.split("px 0 ").length === 9,
    },
    { name: "invalid: bad color", input: null, opts: { color: "glowy" }, error: "isn't a color" },
  ],
};
export default def;
