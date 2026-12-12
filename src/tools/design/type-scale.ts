import { ToolError, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { base: number; ratio: string; up: number; down: number; unit: "rem" | "px" };

const RATIOS: [string, string][] = [
  ["1.067", "Minor second 1.067"],
  ["1.125", "Major second 1.125"],
  ["1.2", "Minor third 1.2"],
  ["1.25", "Major third 1.25"],
  ["1.333", "Perfect fourth 1.333"],
  ["1.414", "Augmented fourth 1.414"],
  ["1.5", "Perfect fifth 1.5"],
  ["1.618", "Golden ratio 1.618"],
];

export function steps(base: number, ratio: number, up: number, down: number) {
  return Array.from({ length: up + down + 1 }, (_, i) => {
    const step = up - i;
    const px = base * ratio ** step;
    // Big type needs tighter leading; body copy wants about 1.5.
    const lh = px >= 40 ? 1.1 : px >= 24 ? 1.25 : 1.5;
    return { step, px, lh };
  });
}

const def: ToolDef<null, string, Opt> = {
  id: "type-scale",
  name: "Type Scale",
  category: "Design",
  template: "generator",
  keywords: ["type scale", "modular scale", "font sizes", "typography scale", "heading sizes", "golden ratio fonts"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A modular scale of font sizes from one base size and a ratio, with a line height for each, as CSS custom properties ready to paste.",
  options: {
    defaults: { base: 16, ratio: "1.25", up: 5, down: 2, unit: "rem" },
    fields: [
      { key: "base", label: "Base size", type: "number", min: 8, max: 32, unit: "px" },
      { key: "ratio", label: "Ratio", type: "select", choices: RATIOS },
      { key: "up", label: "Steps up", type: "slider", min: 1, max: 8 },
      { key: "down", label: "Steps down", type: "slider", min: 0, max: 4 },
      {
        key: "unit",
        label: "Unit",
        type: "segmented",
        choices: [
          ["rem", "rem"],
          ["px", "px"],
        ],
      },
    ],
  },
  async run(_, o) {
    const base = Number(o.base);
    if (!(base >= 8 && base <= 32)) throw new ToolError("Pick a base size from 8 to 32 px.");
    const ratio = Number(o.ratio);
    if (!RATIOS.some(([r]) => Number(r) === ratio)) throw new ToolError("Pick one of the listed ratios.");
    const rows = steps(base, ratio, int(o.up, 1, 8, 5), int(o.down, 0, 4, 2));
    const v = (px: number) => (o.unit === "px" ? `${+px.toFixed(2)}px` : `${+(px / 16).toFixed(4)}rem`);
    return [
      `/* ${RATIOS.find(([r]) => Number(r) === ratio)![1]} from ${base}px */`,
      ":root {",
      ...rows.map(
        (r) =>
          `  --step-${r.step < 0 ? `n${-r.step}` : r.step}: ${v(r.px)}; /* ${+r.px.toFixed(1)}px, line-height ${r.lh} */`,
      ),
      "}",
    ].join("\n");
  },
  preview(_, o) {
    const ratio = Number(o.ratio) || 1.25;
    return steps(Number(o.base) || 16, ratio, int(o.up, 1, 8, 5), int(o.down, 0, 4, 2)).map((r) => ({
      style: {
        fontSize: `${r.px}px`,
        lineHeight: String(r.lh),
        padding: "4px 0",
        overflow: "hidden",
        whiteSpace: "nowrap",
      },
      text: "Quick brown fox",
      label: `step ${r.step} · ${+r.px.toFixed(1)}px`,
    }));
  },
  examples: [
    {
      name: "major third from 16px",
      input: null,
      expect: (s) =>
        s.includes("--step-5: 3.0518rem; /* 48.8px, line-height 1.1 */") &&
        s.includes("--step-0: 1rem; /* 16px, line-height 1.5 */") &&
        s.includes("--step-n2: 0.64rem;"),
    },
    {
      name: "edge: pixels and the golden ratio",
      input: null,
      opts: { unit: "px", ratio: "1.618", up: 2, down: 0 },
      expect: (s) => s.includes("--step-2: 41.89px") && s.includes("--step-1: 25.89px") && !s.includes("step-n"),
    },
    { name: "invalid: base too big", input: null, opts: { base: 99 }, error: "8 to 32" },
  ],
};
export default def;
