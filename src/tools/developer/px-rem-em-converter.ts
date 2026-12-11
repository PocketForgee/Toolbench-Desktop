import { ToolError, type Stat, type ToolDef } from "../../core/types";

type Opt = { base: number; parent: number };

const round = (n: number) => String(Math.round(n * 10000) / 10000);

const def: ToolDef<string, Stat[], Opt> = {
  id: "px-rem-em-converter",
  name: "px ⇄ rem / em Converter",
  category: "Developer",
  template: "converter",
  keywords: ["px to rem", "rem to px", "em to px", "css units", "font size converter", "pt to px"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Converts CSS lengths between px, rem, em, pt and %. rem follows the root font size (16px in browsers unless changed); em and % follow the parent's.",
  options: {
    defaults: { base: 16, parent: 16 },
    fields: [
      { key: "base", label: "Root font size", type: "number", min: 1, max: 100, unit: "px" },
      { key: "parent", label: "Parent font size (for em and %)", type: "number", min: 1, max: 200, unit: "px" },
    ],
  },
  async run(text, o) {
    const t = text.trim().toLowerCase();
    if (!t) return [];
    const m = /^(-?\d*\.?\d+)\s*(px|rem|em|pt|%)?$/.exec(t);
    if (!m) throw new ToolError("Enter a length like 24px, 1.5rem, 12pt or 150%.");
    const base = o.base > 0 && o.base <= 100 ? o.base : 16;
    const parent = o.parent > 0 && o.parent <= 200 ? o.parent : base;
    const v = Number(m[1]);
    const unit = m[2] ?? "px";
    // CSS: 1pt = 1/72 in, 1px = 1/96 in, so 1pt = 4/3 px.
    const px =
      unit === "px"
        ? v
        : unit === "rem"
          ? v * base
          : unit === "em"
            ? v * parent
            : unit === "pt"
              ? (v * 4) / 3
              : (v / 100) * parent;
    return [
      { label: "px", value: `${round(px)}px` },
      { label: "rem", value: `${round(px / base)}rem` },
      { label: "em", value: `${round(px / parent)}em` },
      { label: "pt", value: `${round((px * 3) / 4)}pt` },
      { label: "%", value: `${round((100 * px) / parent)}%` },
    ];
  },
  examples: [
    {
      name: "24px",
      input: "24px",
      expect: [
        { label: "px", value: "24px" },
        { label: "rem", value: "1.5rem" },
        { label: "em", value: "1.5em" },
        { label: "pt", value: "18pt" },
        { label: "%", value: "150%" },
      ],
    },
    {
      name: "edge: rem with a 10px root",
      input: "2.4rem",
      opts: { base: 10 },
      expect: (o) => o[0]!.value === "24px" && o[2]!.value === "1.5em",
    },
    { name: "invalid: unknown unit", input: "3vw", error: "Enter a length" },
  ],
};
export default def;
