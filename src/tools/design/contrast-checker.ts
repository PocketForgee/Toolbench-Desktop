import type { CalcResult, PreviewBox, ToolDef } from "../../core/types";
import { colorOpt, contrast, fromOklch, hex, over, parseColor, ratio, toOklch, type RGB } from "../_lib/color";

type Opt = { fg: string; bg: string };

const WHITE: RGB = { r: 255, g: 255, b: 255, a: 1 };

/** The text color nearest to fg (by OKLCH lightness, same hue) that reaches `target` on bg. */
export function fixText(fg: RGB, bg: RGB, target: number): RGB | undefined {
  const o = toOklch(fg);
  let best: RGB | undefined;
  let bestD = Infinity;
  for (const dir of [-1, 1]) {
    for (let step = 1; step <= 100; step++) {
      const l = o.l + (dir * step) / 100;
      if (l < 0 || l > 1) break;
      const c = fromOklch(l, o.c, o.h);
      if (contrast(c, bg) >= target) {
        if (step < bestD) [best, bestD] = [c, step];
        break;
      }
    }
  }
  return best;
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "contrast-checker",
  name: "Contrast Checker",
  category: "Design",
  template: "calculator",
  keywords: ["contrast checker", "wcag", "color contrast", "accessibility", "aa aaa", "contrast ratio", "a11y"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "WCAG 2 contrast ratio of text on a background, with pass or fail for AA and AAA, and the closest text color that passes when it doesn't. See-through colors are blended first.",
  options: {
    defaults: { fg: "#6b7280", bg: "#ffffff" },
    fields: [
      { key: "fg", label: "Text", type: "color" },
      { key: "bg", label: "Background", type: "color" },
    ],
  },
  async run(_, o) {
    const bg = over(colorOpt(o.bg, "background color"), WHITE);
    const fg = over(colorOpt(o.fg, "text color"), bg);
    const r = contrast(fg, bg);
    const pass = (min: number) => (r >= min ? "Pass" : "Fail");
    const rows: [string, string][] = [
      ["Normal text, AA (4.5:1)", pass(4.5)],
      ["Large text, AA (3:1)", pass(3)],
      ["Normal text, AAA (7:1)", pass(7)],
      ["Large text, AAA (4.5:1)", pass(4.5)],
      ["Icons and borders (3:1)", pass(3)],
    ];
    if (r < 4.5) {
      const fix = fixText(fg, bg, 4.5);
      rows.push(["Closest text color that passes AA", fix ? hex(fix) : "None at this hue: try another background"]);
    }
    return { primary: { label: "Contrast ratio", value: ratio(r) }, rows };
  },
  preview(_, o): PreviewBox[] {
    const bg = over(parseColor(o.bg), WHITE);
    const fg = hex(over(parseColor(o.fg), bg));
    return [
      {
        style: { background: hex(bg), color: fg, fontSize: "16px", padding: "16px" },
        text: "Normal text at 16px reads like this",
      },
      { style: { background: hex(bg), color: fg, fontSize: "24px", fontWeight: "700" }, text: "Large text" },
    ];
  },
  examples: [
    {
      name: "grey text on white",
      input: null,
      expect: (r) =>
        r.primary.value === "4.83:1" && r.rows![0]![1] === "Pass" && r.rows![2]![1] === "Fail" && r.rows!.length === 5,
    },
    {
      name: "edge: failing text gets a fix that passes",
      input: null,
      opts: { fg: "#9ca3af" },
      expect: (r) => {
        const fix = r.rows!.at(-1)![1];
        return r.primary.value === "2.53:1" && contrast(parseColor(fix), parseColor("#fff")) >= 4.5;
      },
    },
    {
      name: "edge: half-transparent black reads as grey",
      input: null,
      opts: { fg: "rgb(0 0 0 / 50%)" },
      expect: (r) => r.primary.value === "3.97:1",
    },
    { name: "invalid: empty background", input: null, opts: { bg: "" }, error: "background color" },
  ],
};
export default def;
