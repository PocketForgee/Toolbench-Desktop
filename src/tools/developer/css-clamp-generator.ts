import { ToolError, type ToolDef } from "../../core/types";

type Opt = { minSize: number; maxSize: number; minVw: number; maxVw: number; root: number; property: string };

const n4 = (n: number) => String(Math.round(n * 10000) / 10000);

const def: ToolDef<null, string, Opt> = {
  id: "css-clamp-generator",
  name: "CSS clamp() Generator",
  category: "Developer",
  template: "generator",
  keywords: ["css clamp", "fluid typography", "responsive font size", "clamp generator", "fluid spacing"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A clamp() that grows a size smoothly from a small screen to a large one and stops at both ends. In rem, so it still follows the reader's font-size setting.",
  options: {
    defaults: { minSize: 16, maxSize: 24, minVw: 360, maxVw: 1280, root: 16, property: "font-size" },
    fields: [
      { key: "minSize", label: "Smallest size", type: "number", min: 0, unit: "px" },
      { key: "maxSize", label: "Largest size", type: "number", min: 0, unit: "px" },
      { key: "minVw", label: "From screen width", type: "number", min: 1, unit: "px" },
      { key: "maxVw", label: "To screen width", type: "number", min: 1, unit: "px" },
      { key: "root", label: "Root font size", type: "number", min: 1, max: 100, unit: "px" },
      { key: "property", label: "Property", type: "text" },
    ],
  },
  async run(_, o) {
    const ok = (x: number) => Number.isFinite(x) && x >= 0 && x < 1e6;
    if (![o.minSize, o.maxSize, o.minVw, o.maxVw].every(ok))
      throw new ToolError("Enter sizes and widths of 0 or more.");
    if (!(o.maxVw > o.minVw)) throw new ToolError("The “to” screen width must be larger than the “from” width.");
    const root = o.root > 0 && o.root <= 100 ? o.root : 16;
    // Straight line through (minVw, minSize) and (maxVw, maxSize): size = intercept + slope · 100vw.
    const slope = (o.maxSize - o.minSize) / (o.maxVw - o.minVw);
    const intercept = o.minSize - slope * o.minVw;
    const [lo, hi] = o.minSize <= o.maxSize ? [o.minSize, o.maxSize] : [o.maxSize, o.minSize];
    const sign = intercept < 0 ? "-" : "+";
    const value = `clamp(${n4(lo / root)}rem, ${n4(slope * 100)}vw ${sign} ${n4(Math.abs(intercept) / root)}rem, ${n4(hi / root)}rem)`;
    const prop =
      typeof o.property === "string" && /^[a-z-]+$/i.test(o.property.trim()) ? o.property.trim() : "font-size";
    return `${prop}: ${value};`;
  },
  examples: [
    { name: "16→24px from 360 to 1280", input: null, expect: "font-size: clamp(1rem, 0.8696vw + 0.8043rem, 1.5rem);" },
    {
      name: "edge: shrinking spacing",
      input: null,
      opts: { minSize: 48, maxSize: 24, property: "padding" },
      expect: "padding: clamp(1.5rem, -2.6087vw + 3.587rem, 3rem);",
    },
    { name: "invalid: widths backwards", input: null, opts: { minVw: 1280, maxVw: 360 }, error: "must be larger" },
  ],
};
export default def;
