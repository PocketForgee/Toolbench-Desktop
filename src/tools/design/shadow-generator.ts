import type { ToolDef } from "../../core/types";
import { colorOpt, rgbText } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  layers: number;
  inset: boolean;
};

const def: ToolDef<null, string, Opt> = {
  id: "shadow-generator",
  name: "Shadow Generator",
  category: "Design",
  template: "generator",
  keywords: ["box-shadow", "css shadow", "drop shadow", "layered shadow", "smooth shadow", "elevation"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Writes a CSS box-shadow. Layers split one shadow into several softer ones, each twice as far and faint, which looks closer to real light.",
  options: {
    defaults: { x: 0, y: 8, blur: 24, spread: 0, color: "#000000", opacity: 16, layers: 3, inset: false },
    fields: [
      { key: "x", label: "Across", type: "slider", min: -50, max: 50 },
      { key: "y", label: "Down", type: "slider", min: -50, max: 50 },
      { key: "blur", label: "Blur", type: "slider", min: 0, max: 100 },
      { key: "spread", label: "Spread", type: "slider", min: -50, max: 50 },
      { key: "color", label: "Color", type: "color" },
      { key: "opacity", label: "Strength", type: "slider", min: 0, max: 100, ends: ["0%", "100%"] },
      { key: "layers", label: "Layers", type: "slider", min: 1, max: 6 },
      { key: "inset", label: "Inside the box (inset)", type: "toggle" },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color);
    const n = int(o.layers, 1, 6, 1);
    const [x, y, blur, spread] = [
      int(o.x, -500, 500, 0),
      int(o.y, -500, 500, 8),
      int(o.blur, 0, 500, 24),
      int(o.spread, -500, 500, 0),
    ];
    const alpha = int(o.opacity, 0, 100, 16) / 100;
    const px = (v: number) => (v === 0 ? "0" : `${+v.toFixed(1)}px`);
    // Layer i of n: offset and blur double each time; together they add up to the strength asked for.
    const layers = Array.from({ length: n }, (_, i) => {
      const k = n === 1 ? 1 : 2 ** i / 2 ** (n - 1);
      const a = n === 1 ? alpha : alpha / Math.sqrt(n);
      return `${o.inset === true ? "inset " : ""}${px(x * k)} ${px(y * k)} ${px(blur * k)}${spread ? ` ${px(spread * k)}` : ""} ${rgbText({ ...c, a: +a.toFixed(3) })}`;
    });
    return `box-shadow:\n  ${layers.join(",\n  ")};`;
  },
  preview: (out) => [
    {
      style: {
        background: "#ffffff",
        boxShadow: out.replace(/^box-shadow:\s*|;$/g, "").replace(/\s+/g, " "),
        minHeight: "120px",
      },
      backdrop: { background: "#f1f1f4", padding: "40px" },
    },
  ],
  examples: [
    {
      name: "a soft three-layer card shadow",
      input: null,
      expect:
        "box-shadow:\n  0 2px 6px rgb(0 0 0 / 0.092),\n  0 4px 12px rgb(0 0 0 / 0.092),\n  0 8px 24px rgb(0 0 0 / 0.092);",
    },
    {
      name: "edge: one inset layer with spread",
      input: null,
      opts: { layers: 1, inset: true, spread: 4, opacity: 50, color: "#123456" },
      expect: "box-shadow:\n  inset 0 8px 24px 4px rgb(18 52 86 / 0.5);",
    },
    {
      name: "edge: zero strength is still valid CSS",
      input: null,
      opts: { layers: 1, opacity: 0 },
      expect: "box-shadow:\n  0 8px 24px rgb(0 0 0 / 0);",
    },
    { name: "invalid: bad color", input: null, opts: { color: "shadow" }, error: "isn't a color" },
  ],
};
export default def;
