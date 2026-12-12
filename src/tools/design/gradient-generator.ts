import { ToolError, type ToolDef } from "../../core/types";
import { hex, parseColor } from "../_lib/color";
import { int } from "../_lib/random";

type Opt = { kind: "linear" | "radial" | "conic"; angle: number; colors: string; smooth: boolean };

/** "red, #00f 40%, hsl(0 0% 50%) 80%" → stops. Commas inside rgb()/hsl() don't split. */
export function stops(text: string): string[] {
  const parts: string[] = [];
  let depth = 0,
    cur = "";
  for (const ch of text) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === "\n") && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  const out = parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = /^(.*?)(?:\s+(-?\d+(?:\.\d+)?%))?(?:\s+(-?\d+(?:\.\d+)?%))?$/s.exec(p)!;
      return [hex(parseColor(m[1]!)), m[2], m[3]].filter(Boolean).join(" ");
    });
  if (out.length < 2) throw new ToolError("A gradient needs at least two colors, separated by commas.");
  return out;
}

const def: ToolDef<null, string, Opt> = {
  id: "gradient-generator",
  name: "Gradient Generator",
  category: "Design",
  template: "generator",
  keywords: [
    "css gradient",
    "linear-gradient",
    "radial gradient",
    "conic gradient",
    "background gradient",
    "oklch gradient",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Builds a CSS linear, radial or conic gradient from colors and optional stop positions. Smooth mode blends in OKLCH, which avoids the grey middle that sRGB blends get.",
  options: {
    defaults: { kind: "linear", angle: 135, colors: "#ff7a59, #ffd36e 50%, #4dd4ac", smooth: true },
    fields: [
      {
        key: "kind",
        label: "Shape",
        type: "segmented",
        choices: [
          ["linear", "Linear"],
          ["radial", "Radial"],
          ["conic", "Conic"],
        ],
      },
      { key: "angle", label: "Angle", type: "slider", min: 0, max: 360, step: 5, when: (o) => o.kind !== "radial" },
      {
        key: "colors",
        label: "Colors",
        type: "text",
        multiline: true,
        hint: "Separate with commas; add a position like 40% after a color",
      },
      {
        key: "smooth",
        label: "Smooth blend (OKLCH)",
        type: "toggle",
        hint: "Older browsers get the plain line above it",
      },
    ],
  },
  async run(_, o) {
    const list = stops(typeof o.colors === "string" ? o.colors : "").join(", ");
    const angle = int(o.angle, 0, 360, 135);
    const kind = o.kind === "radial" || o.kind === "conic" ? o.kind : "linear";
    const head = (space: string) =>
      kind === "radial" ? `circle${space}` : kind === "conic" ? `from ${angle}deg${space}` : `${angle}deg${space}`;
    const g = (space: string) => `background: ${kind}-gradient(${head(space)}, ${list});`;
    return [
      `background: ${list.split(" ")[0]!.replace(",", "")};`,
      g(""),
      ...(o.smooth === true ? [g(" in oklch")] : []),
    ].join("\n");
  },
  preview(out) {
    const last = out
      .split("\n")
      .at(-1)!
      .replace(/^background: |;$/g, "");
    return [{ style: { background: last, minHeight: "160px" } }];
  },
  examples: [
    {
      name: "a warm three-color blend",
      input: null,
      expect:
        "background: #ff7a59;\nbackground: linear-gradient(135deg, #ff7a59, #ffd36e 50%, #4dd4ac);\nbackground: linear-gradient(135deg in oklch, #ff7a59, #ffd36e 50%, #4dd4ac);",
    },
    {
      name: "edge: conic with rgb() commas and two-position stops",
      input: null,
      opts: { kind: "conic", angle: 90, colors: "rgb(255, 0, 0) 0% 25%, blue 25% 50%", smooth: false },
      expect: "background: #ff0000;\nbackground: conic-gradient(from 90deg, #ff0000 0% 25%, #0000ff 25% 50%);",
    },
    {
      name: "edge: radial",
      input: null,
      opts: { kind: "radial", colors: "white\nblack" },
      expect: (s) => s.endsWith("radial-gradient(circle in oklch, #ffffff, #000000);"),
    },
    { name: "invalid: one color", input: null, opts: { colors: "red" }, error: "two colors" },
  ],
};
export default def;
