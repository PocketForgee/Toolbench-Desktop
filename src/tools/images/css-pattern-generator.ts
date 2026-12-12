import { ToolError, type PreviewBox, type ToolDef } from "../../core/types";
import { col, px, own } from "../_lib/graphic";

type Opt = { kind: string; size: number; fg: string; bg: string };

const CSS: Record<string, [label: string, f: (s: number, f: string) => [image: string, size: string, pos?: string]]> = {
  dots: ["Dots", (s, f) => [`radial-gradient(${f} 15%, transparent 16%)`, `${s}px ${s}px`]],
  grid: [
    "Grid",
    (s, f) => [
      `linear-gradient(${f} 1px, transparent 1px), linear-gradient(90deg, ${f} 1px, transparent 1px)`,
      `${s}px ${s}px`,
    ],
  ],
  stripes: [
    "Diagonal stripes",
    (s, f) => [`repeating-linear-gradient(45deg, ${f} 0 ${s / 4}px, transparent ${s / 4}px ${s / 2}px)`, "auto"],
  ],
  checker: [
    "Checkerboard",
    (s, f) => [`conic-gradient(${f} 25%, transparent 0 50%, ${f} 0 75%, transparent 0)`, `${s}px ${s}px`],
  ],
  lines: ["Horizontal lines", (s, f) => [`linear-gradient(${f} 1px, transparent 1px)`, `100% ${s}px`]],
  zigzag: [
    "Zigzag",
    (s, f) => [
      `linear-gradient(135deg, ${f} 25%, transparent 25%) -${s / 2}px 0, linear-gradient(225deg, ${f} 25%, transparent 25%) -${s / 2}px 0, linear-gradient(315deg, ${f} 25%, transparent 25%), linear-gradient(45deg, ${f} 25%, transparent 25%)`,
      `${s}px ${s}px`,
    ],
  ],
};

export function cssPattern(o: Opt): string {
  const p = own(CSS, o.kind);
  if (!p) throw new ToolError("Pick a pattern.");
  const [image, size] = p[1](px(o.size, "Size", 4, 400), col(o.fg, "Pattern colour"));
  return `background-color: ${col(o.bg, "Background")};\nbackground-image: ${image};\nbackground-size: ${size};`;
}

const def: ToolDef<null, string, Opt> = {
  id: "css-pattern-generator",
  name: "CSS Pattern Generator",
  category: "Images",
  template: "generator",
  keywords: ["css background pattern", "pure css pattern", "css dots background", "css grid lines background"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make background patterns in pure CSS (dots, grid, stripes, checks, lines, zigzag) with no image files: copy three lines into any element's style.",
  options: {
    defaults: { kind: "dots", size: 24, fg: "#2b2838", bg: "#f7f2e8" },
    fields: [
      { key: "kind", label: "Pattern", type: "select", choices: Object.entries(CSS).map(([k, v]) => [k, v[0]]) },
      { key: "size", label: "Size", type: "slider", min: 4, max: 120 },
      { key: "fg", label: "Pattern colour", type: "color" },
      { key: "bg", label: "Background", type: "color" },
    ],
  },
  async run(_, o) {
    return cssPattern(o);
  },
  preview(out): PreviewBox[] {
    const style: Record<string, string> = { height: "160px", borderRadius: "12px" };
    for (const line of out.split("\n")) {
      const m = /^([a-z-]+):\s*(.*);$/.exec(line);
      if (m) style[m[1]!.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = m[2]!;
    }
    return [{ style }];
  },
  examples: [
    {
      name: "dots every 24 px",
      input: null,
      expect: (s) => s.includes("radial-gradient(#2b2838 15%") && s.endsWith("background-size: 24px 24px;"),
    },
    {
      name: "edge: stripes size by the gradient",
      input: null,
      opts: { kind: "stripes", size: 40 },
      expect: (s) => s.includes("0 10px, transparent 10px 20px"),
    },
    { name: "invalid: unknown colour", input: null, opts: { fg: "blurple" }, error: "isn't a color" },
  ],
};
export default def;
