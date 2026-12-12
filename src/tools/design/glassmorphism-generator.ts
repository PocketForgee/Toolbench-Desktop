import type { ToolDef } from "../../core/types";
import { colorOpt, rgbText } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { color: string; opacity: number; blur: number; saturate: number; border: boolean; radius: number };

const def: ToolDef<null, string, Opt> = {
  id: "glassmorphism-generator",
  name: "Glassmorphism Generator",
  category: "Design",
  template: "generator",
  keywords: ["glassmorphism", "frosted glass", "backdrop-filter", "glass card", "blur background", "css glass"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes CSS for a frosted-glass panel: a see-through tint, backdrop blur and saturation, a light edge, and a solid fallback for browsers without backdrop-filter.",
  options: {
    defaults: { color: "#ffffff", opacity: 20, blur: 12, saturate: 160, border: true, radius: 16 },
    fields: [
      { key: "color", label: "Tint", type: "color" },
      { key: "opacity", label: "Tint strength", type: "slider", min: 0, max: 100, ends: ["Clear", "Solid"] },
      { key: "blur", label: "Blur", type: "slider", min: 0, max: 40 },
      { key: "saturate", label: "Saturation behind", type: "slider", min: 100, max: 200, step: 10 },
      { key: "border", label: "Light edge", type: "toggle" },
      { key: "radius", label: "Corner radius", type: "slider", min: 0, max: 48 },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color, "tint");
    const a = int(o.opacity, 0, 100, 20) / 100;
    const filter = `blur(${int(o.blur, 0, 100, 12)}px) saturate(${int(o.saturate, 0, 300, 160)}%)`;
    return [
      ".glass {",
      `  background: ${rgbText({ ...c, a })};`,
      `  backdrop-filter: ${filter};`,
      `  -webkit-backdrop-filter: ${filter};`,
      ...(o.border === false
        ? []
        : [`  border: 1px solid ${rgbText({ ...c, a: Math.min(1, +(a + 0.15).toFixed(2)) })};`]),
      `  border-radius: ${int(o.radius, 0, 200, 16)}px;`,
      "}",
      "",
      "/* Without backdrop-filter the tint alone must carry the text. */",
      "@supports not (backdrop-filter: blur(1px)) {",
      `  .glass { background: ${rgbText({ ...c, a: Math.max(a, 0.85) })}; }`,
      "}",
    ].join("\n");
  },
  preview(out) {
    const get = (k: string) => new RegExp(`^  ${k}: (.+);$`, "m").exec(out)?.[1] ?? "";
    return [
      {
        style: {
          background: get("background"),
          backdropFilter: get("backdrop-filter"),
          WebkitBackdropFilter: get("backdrop-filter"),
          border: get("border"),
          borderRadius: get("border-radius"),
          minHeight: "120px",
        },
        backdrop: {
          background:
            "radial-gradient(circle at 25% 30%, #ff7a59 0 22%, transparent 23%), radial-gradient(circle at 75% 70%, #4dd4ac 0 25%, transparent 26%), #c9c2ff",
        },
      },
    ];
  },
  examples: [
    {
      name: "a white frosted card",
      input: null,
      expect: (s) =>
        s.includes("  background: rgb(255 255 255 / 0.2);") &&
        s.includes("  -webkit-backdrop-filter: blur(12px) saturate(160%);") &&
        s.includes("  border: 1px solid rgb(255 255 255 / 0.35);") &&
        s.includes(".glass { background: rgb(255 255 255 / 0.85); }"),
    },
    {
      name: "edge: dark tint, no edge",
      input: null,
      opts: { color: "#0f172a", opacity: 60, border: false },
      expect: (s) => s.includes("rgb(15 23 42 / 0.6)") && !s.includes("border:"),
    },
    { name: "invalid: no tint", input: null, opts: { color: "" }, error: "tint" },
  ],
};
export default def;
