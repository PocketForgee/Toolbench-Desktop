import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { minSize: number; maxSize: number; minVw: number; maxVw: number; root: number };

const n = (x: number, d = 4) => String(+x.toFixed(d));

/** CSS clamp() that grows linearly from minSize at minVw to maxSize at maxVw (all px). */
export function fluid(o: Opt) {
  const slope = (o.maxSize - o.minSize) / (o.maxVw - o.minVw);
  const intercept = o.minSize - slope * o.minVw;
  const clamp = `clamp(${n(o.minSize / o.root)}rem, ${n(intercept / o.root)}rem + ${n(slope * 100)}vw, ${n(o.maxSize / o.root)}rem)`;
  const at = (vw: number) => Math.min(o.maxSize, Math.max(o.minSize, intercept + slope * vw));
  return { slope, intercept, clamp, at };
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "responsive-font-calculator",
  name: "Responsive Font Calculator",
  category: "Design",
  template: "calculator",
  keywords: ["fluid typography", "css clamp", "responsive font size", "vw font size", "clamp calculator", "fluid type"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "The CSS clamp() for text that grows smoothly from a phone to a desktop width, using rem so browser zoom and text-size settings still work.",
  options: {
    defaults: { minSize: 16, maxSize: 24, minVw: 360, maxVw: 1280, root: 16 },
    fields: [
      { key: "minSize", label: "Smallest size", type: "number", min: 1, unit: "px" },
      { key: "maxSize", label: "Largest size", type: "number", min: 1, unit: "px" },
      { key: "minVw", label: "From screen width", type: "number", min: 1, unit: "px" },
      { key: "maxVw", label: "To screen width", type: "number", min: 1, unit: "px" },
      { key: "root", label: "Root font size", type: "number", min: 1, unit: "px" },
    ],
  },
  async run(_, o) {
    const ok = (x: number) => Number.isFinite(x) && x > 0 && x < 1e5;
    if (![o.minSize, o.maxSize, o.minVw, o.maxVw, o.root].every(ok))
      throw new ToolError("Every size must be a number above 0.");
    if (o.maxVw <= o.minVw) throw new ToolError("The 'to' screen width must be wider than the 'from' width.");
    if (o.maxSize < o.minSize) throw new ToolError("The largest size must be at least the smallest.");
    const f = fluid(o);
    const rows: [string, string][] = [
      ["Grows by", `${n(f.slope * 100, 3)}px for every 100px of screen width`],
      ["Tailwind", `text-[${f.clamp.replace(/ /g, "_")}]`],
    ];
    // WCAG 1.4.4: text must reach 200% with browser zoom; a vw-heavy clamp can cap that.
    if (o.maxSize > o.minSize * 2.5)
      rows.push([
        "Zoom check",
        "The largest size is over 2.5× the smallest, so zooming in may not reach 200% (WCAG 1.4.4).",
      ]);
    return {
      primary: { label: "CSS", value: `font-size: ${f.clamp};` },
      rows,
      table: {
        caption: "Size at common screen widths",
        head: ["Screen width", "Font size"],
        rows: [320, 360, 390, 768, 1024, 1280, 1440, 1920].map((w) => [`${w}px`, `${n(f.at(w), 2)}px`]),
      },
    };
  },
  examples: [
    {
      name: "16 to 24px from phone to laptop",
      input: null,
      expect: (r) =>
        r.primary.value === "font-size: clamp(1rem, 0.8043rem + 0.8696vw, 1.5rem);" &&
        r.table!.rows[3]!.join() === "768px,19.55px" &&
        r.table!.rows[0]![1] === "16px",
    },
    {
      name: "edge: zoom warning for big jumps",
      input: null,
      opts: { minSize: 16, maxSize: 64 },
      expect: (r) => r.rows!.some(([k]) => k === "Zoom check"),
    },
    { name: "invalid: widths backwards", input: null, opts: { minVw: 1280, maxVw: 360 }, error: "wider than" },
    { name: "invalid: not a number", input: null, opts: { root: NaN }, error: "above 0" },
  ],
};
export default def;
