import type { ToolDef } from "../../core/types";
import { col, SIZE_PRESETS, sizeOf } from "../_lib/graphic";

type Opt = { size: string; kind: "linear" | "radial" | "solid"; a: string; b: string; c: string; angle: number };

export function background(o: Opt): string {
  const [w, h] = sizeOf(o.size);
  const stops = [
    col(o.a, "First colour"),
    col(o.b, "Second colour"),
    ...(String(o.c ?? "").trim() ? [col(o.c, "Third colour")] : []),
  ];
  const st = stops
    .map((c, i) => `<stop offset="${((i / (stops.length - 1)) * 100).toFixed(0)}%" stop-color="${c}"/>`)
    .join("");
  const rad = ((Number(o.angle) || 0) * Math.PI) / 180;
  const [x, y] = [Math.sin(rad) / 2, -Math.cos(rad) / 2];
  const grad =
    o.kind === "radial"
      ? `<radialGradient id="g" cx="50%" cy="40%" r="75%">${st}</radialGradient>`
      : `<linearGradient id="g" x1="${(0.5 - x).toFixed(3)}" y1="${(0.5 - y).toFixed(3)}" x2="${(0.5 + x).toFixed(3)}" y2="${(0.5 + y).toFixed(3)}">${st}</linearGradient>`;
  const fill = o.kind === "solid" ? stops[0] : "url(#g)";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${o.kind === "solid" ? "" : `<defs>${grad}</defs>`}<rect width="100%" height="100%" fill="${fill}"/></svg>`;
}

const def: ToolDef<null, string, Opt> = {
  id: "background-generator",
  name: "Background Generator",
  category: "Images",
  template: "generator",
  image: { name: "background", scale: 1 },
  keywords: ["wallpaper generator", "gradient background", "desktop wallpaper", "phone wallpaper gradient"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make a smooth gradient or solid background at wallpaper sizes (desktop, 4K, phone, square, link preview) from two or three colours. Save as PNG for a wallpaper or SVG for the web.",
  options: {
    defaults: { size: "1920x1080", kind: "linear", a: "#f6d5a8", b: "#b6a6e9", c: "", angle: 135 },
    fields: [
      { key: "size", label: "Size", type: "select", choices: SIZE_PRESETS },
      {
        key: "kind",
        label: "Style",
        type: "segmented",
        choices: [
          ["linear", "Linear"],
          ["radial", "Radial"],
          ["solid", "Solid"],
        ],
      },
      { key: "a", label: "Colour 1", type: "color" },
      { key: "b", label: "Colour 2", type: "color", when: (o) => o.kind !== "solid" },
      { key: "c", label: "Colour 3 (optional)", type: "text", placeholder: "#ffffff", when: (o) => o.kind !== "solid" },
      { key: "angle", label: "Angle", type: "slider", min: 0, max: 360, when: (o) => o.kind === "linear" },
    ],
  },
  async run(_, o) {
    return background(o);
  },
  examples: [
    {
      name: "a diagonal two-colour gradient",
      input: null,
      expect: (s) => s.includes('width="1920" height="1080"') && (s.match(/<stop/g) ?? []).length === 2,
    },
    {
      name: "edge: three colours, radial",
      input: null,
      opts: { kind: "radial", c: "#ffffff" },
      expect: (s) => s.includes("radialGradient") && s.includes('offset="50%"'),
    },
    { name: "invalid: a colour that isn't one", input: null, opts: { a: "sky" }, error: "isn't a color" },
  ],
};
export default def;
