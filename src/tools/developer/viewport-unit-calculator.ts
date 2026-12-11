import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { value: number; unit: "px" | "vw" | "vh"; width: number; height: number };

const r = (n: number, d = 3) => String(Math.round(n * 10 ** d) / 10 ** d);

const def: ToolDef<null, CalcResult, Opt> = {
  id: "viewport-unit-calculator",
  name: "Viewport Unit Calculator",
  category: "Developer",
  template: "calculator",
  keywords: ["vw to px", "px to vw", "viewport units", "vh calculator", "vmin vmax", "responsive css"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about: "Converts between px and vw, vh, vmin and vmax for a given screen size. 1vw is 1% of the viewport width.",
  options: {
    defaults: { value: 48, unit: "px", width: 1440, height: 900 },
    fields: [
      { key: "value", label: "Value", type: "number", step: 0.1 },
      {
        key: "unit",
        label: "Unit",
        type: "segmented",
        choices: [
          ["px", "px"],
          ["vw", "vw"],
          ["vh", "vh"],
        ],
      },
      { key: "width", label: "Viewport width", type: "number", min: 1, max: 10000, unit: "px" },
      { key: "height", label: "Viewport height", type: "number", min: 1, max: 10000, unit: "px" },
    ],
  },
  async run(_, o) {
    if (!(o.width >= 1 && o.width <= 10000 && o.height >= 1 && o.height <= 10000))
      throw new ToolError("Enter a viewport from 1 to 10,000 px each way.");
    if (!Number.isFinite(o.value)) throw new ToolError("Enter a value.");
    const px = o.unit === "vw" ? (o.value * o.width) / 100 : o.unit === "vh" ? (o.value * o.height) / 100 : o.value;
    const min = Math.min(o.width, o.height),
      max = Math.max(o.width, o.height);
    return {
      primary:
        o.unit === "px"
          ? { label: `of a ${o.width}px-wide screen`, value: `${r((100 * px) / o.width)}vw` }
          : { label: `at ${o.width} × ${o.height}`, value: `${r(px, 2)}px` },
      rows: [
        ["px", `${r(px, 2)}px`],
        ["vw", `${r((100 * px) / o.width)}vw`],
        ["vh", `${r((100 * px) / o.height)}vh`],
        ["vmin", `${r((100 * px) / min)}vmin`],
        ["vmax", `${r((100 * px) / max)}vmax`],
      ],
    };
  },
  examples: [
    {
      name: "48px on a laptop",
      input: null,
      expect: (o) => o.primary.value === "3.333vw" && o.rows![2]![1] === "5.333vh",
    },
    {
      name: "edge: vw to px on a phone",
      input: null,
      opts: { value: 5, unit: "vw", width: 390, height: 844 },
      expect: (o) => o.primary.value === "19.5px" && o.rows![3]![1] === "5vmin",
    },
    { name: "invalid: zero width", input: null, opts: { width: 0 }, error: "viewport" },
  ],
};
export default def;
