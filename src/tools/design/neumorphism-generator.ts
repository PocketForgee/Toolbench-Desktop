import type { ToolDef } from "../../core/types";
import { colorOpt, hex, type RGB } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = {
  color: string;
  shape: "flat" | "pressed" | "convex" | "concave";
  distance: number;
  blur: number;
  intensity: number;
  radius: number;
};

const scale = (c: RGB, k: number): RGB => ({
  r: Math.min(255, c.r * k),
  g: Math.min(255, c.g * k),
  b: Math.min(255, c.b * k),
  a: 1,
});

const def: ToolDef<null, string, Opt> = {
  id: "neumorphism-generator",
  name: "Neumorphism Generator",
  category: "Design",
  template: "generator",
  keywords: ["neumorphism", "soft ui", "neumorphic", "inset shadow", "embossed button", "css soft shadow"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Soft UI in CSS: a light and a dark shadow made from the background color, so a shape looks raised, pressed, domed or hollow. Low contrast by nature: keep labels and borders readable.",
  options: {
    defaults: { color: "#e0e5ec", shape: "flat", distance: 10, blur: 20, intensity: 15, radius: 24 },
    fields: [
      { key: "color", label: "Background", type: "color" },
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["flat", "Raised"],
          ["pressed", "Pressed"],
          ["convex", "Domed"],
          ["concave", "Hollow"],
        ],
      },
      { key: "distance", label: "Distance", type: "slider", min: 1, max: 50 },
      { key: "blur", label: "Blur", type: "slider", min: 0, max: 100 },
      { key: "intensity", label: "Intensity", type: "slider", min: 1, max: 60, ends: ["Subtle", "Strong"] },
      { key: "radius", label: "Corner radius", type: "slider", min: 0, max: 100 },
    ],
  },
  async run(_, o) {
    const c = colorOpt(o.color, "background color");
    const k = int(o.intensity, 1, 60, 15) / 100;
    const [light, dark] = [hex(scale(c, 1 + k)), hex(scale(c, 1 - k))];
    const d = int(o.distance, 1, 200, 10);
    const b = int(o.blur, 0, 400, 20);
    const inset = o.shape === "pressed" ? "inset " : "";
    const bg =
      o.shape === "convex"
        ? `linear-gradient(145deg, ${hex(scale(c, 1 + k / 2))}, ${hex(scale(c, 1 - k / 2))})`
        : o.shape === "concave"
          ? `linear-gradient(145deg, ${hex(scale(c, 1 - k / 2))}, ${hex(scale(c, 1 + k / 2))})`
          : hex(c);
    return [
      ".neu {",
      `  border-radius: ${int(o.radius, 0, 400, 24)}px;`,
      `  background: ${bg};`,
      `  box-shadow: ${inset}${d}px ${d}px ${b}px ${dark}, ${inset}-${d}px -${d}px ${b}px ${light};`,
      "}",
    ].join("\n");
  },
  preview(out, o) {
    const get = (k: string) => new RegExp(`^  ${k}: (.+);$`, "m").exec(out)?.[1] ?? "";
    return [
      {
        style: {
          background: get("background"),
          boxShadow: get("box-shadow"),
          borderRadius: get("border-radius"),
          minHeight: "120px",
        },
        backdrop: { background: hex(colorOpt(o.color)), padding: "40px" },
      },
    ];
  },
  examples: [
    {
      name: "a raised card on light grey",
      input: null,
      expect:
        ".neu {\n  border-radius: 24px;\n  background: #e0e5ec;\n  box-shadow: 10px 10px 20px #bec3c9, -10px -10px 20px #ffffff;\n}",
    },
    {
      name: "edge: pressed uses inset shadows",
      input: null,
      opts: { shape: "pressed" },
      expect: (s) => s.includes("box-shadow: inset 10px 10px 20px #bec3c9, inset -10px -10px 20px #ffffff;"),
    },
    {
      name: "edge: domed has a gradient",
      input: null,
      opts: { shape: "convex", color: "#55b9f3" },
      expect: (s) => s.includes("background: linear-gradient(145deg, ") && s.includes("#55b9f3") === false,
    },
    { name: "invalid: no background", input: null, opts: { color: "" }, error: "background color" },
  ],
};
export default def;
