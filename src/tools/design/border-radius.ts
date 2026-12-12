import type { ToolDef } from "../../core/types";

type Opt = { linked: boolean; all: number; tl: number; tr: number; br: number; bl: number; unit: "px" | "%" | "rem" };

const n = (v: unknown, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1000, Math.max(0, v)) : fallback;

/** The shortest border-radius shorthand for four corners (top-left, top-right, bottom-right, bottom-left). */
export function radius([tl, tr, br, bl]: string[]): string {
  if (tl === tr && tr === br && br === bl) return tl!;
  if (tl === br && tr === bl) return `${tl} ${tr}`;
  if (tr === bl) return `${tl} ${tr} ${br}`;
  return `${tl} ${tr} ${br} ${bl}`;
}

const def: ToolDef<null, string, Opt> = {
  id: "border-radius",
  name: "Border Radius",
  category: "Design",
  template: "generator",
  keywords: ["border-radius", "rounded corners", "css corners", "pill button", "radius shorthand", "rounded box"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Rounds corners: one value for all, or each corner on its own, written as the shortest border-radius shorthand.",
  options: {
    defaults: { linked: false, all: 12, tl: 16, tr: 16, br: 0, bl: 0, unit: "px" },
    fields: [
      { key: "linked", label: "Same on every corner", type: "toggle" },
      { key: "all", label: "Radius", type: "slider", min: 0, max: 100, when: (o) => o.linked === true },
      { key: "tl", label: "Top left", type: "slider", min: 0, max: 100, when: (o) => o.linked !== true },
      { key: "tr", label: "Top right", type: "slider", min: 0, max: 100, when: (o) => o.linked !== true },
      { key: "br", label: "Bottom right", type: "slider", min: 0, max: 100, when: (o) => o.linked !== true },
      { key: "bl", label: "Bottom left", type: "slider", min: 0, max: 100, when: (o) => o.linked !== true },
      {
        key: "unit",
        label: "Unit",
        type: "segmented",
        choices: [
          ["px", "px"],
          ["%", "%"],
          ["rem", "rem"],
        ],
      },
    ],
  },
  async run(_, o) {
    const unit = o.unit === "%" || o.unit === "rem" ? o.unit : "px";
    // rem sliders move in sixteenths, so 16 on the slider is 1rem.
    const v = (x: unknown) => {
      const k = n(x);
      return k === 0 ? "0" : unit === "rem" ? `${+(k / 16).toFixed(4)}rem` : `${+k.toFixed(2)}${unit}`;
    };
    const corners = o.linked === true ? [o.all, o.all, o.all, o.all] : [o.tl, o.tr, o.br, o.bl];
    return `border-radius: ${radius(corners.map(v))};`;
  },
  preview: (out) => [
    {
      style: {
        background: "#c9c2ff",
        border: "2px solid #2b2838",
        minHeight: "120px",
        borderRadius: out.replace(/^border-radius: |;$/g, ""),
      },
    },
  ],
  examples: [
    { name: "a top-rounded card", input: null, expect: "border-radius: 16px 16px 0 0;" },
    {
      name: "edge: all corners in rem",
      input: null,
      opts: { linked: true, all: 8, unit: "rem" },
      expect: "border-radius: 0.5rem;",
    },
    {
      name: "edge: three-value and four-value forms",
      input: null,
      opts: { tl: 10, tr: 20, br: 30, bl: 20, unit: "%" },
      expect: "border-radius: 10% 20% 30%;",
    },
  ],
};
export default def;
