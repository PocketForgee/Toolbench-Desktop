import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { value: number; grid: "4" | "8" | "10" | "12" };

const def: ToolDef<null, CalcResult, Opt> = {
  id: "8px-grid-calculator",
  name: "8px Grid Calculator",
  category: "Developer",
  template: "calculator",
  keywords: ["8px grid", "spacing scale", "4px grid", "baseline grid", "design spacing", "snap to grid"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Snaps a size to the nearest step of an 8-point (or 4, 10, 12) grid and lists the spacing scale around it, in px and rem.",
  options: {
    defaults: { value: 30, grid: "8" },
    fields: [
      { key: "value", label: "Size", type: "number", min: 0, max: 10000, unit: "px" },
      {
        key: "grid",
        label: "Grid",
        type: "segmented",
        choices: [
          ["4", "4px"],
          ["8", "8px"],
          ["10", "10px"],
          ["12", "12px"],
        ],
      },
    ],
  },
  async run(_, o) {
    if (!(o.value >= 0 && o.value <= 10000)) throw new ToolError("Enter a size from 0 to 10,000 px.");
    const g = Number(["4", "8", "10", "12"].includes(o.grid) ? o.grid : "8");
    const down = Math.floor(o.value / g) * g,
      up = Math.ceil(o.value / g) * g;
    const near = o.value - down <= up - o.value ? down : up;
    const steps = Array.from({ length: 9 }, (_, i) => Math.max(0, near / g - 4 + i) * g).filter(
      (v, i, a) => a.indexOf(v) === i,
    );
    return {
      primary: { label: `nearest on the ${g}px grid (${near / g} × ${g})`, value: `${near}px` },
      rows: [
        ["Round down", `${down}px`],
        ["Round up", `${up}px`],
        ["In rem (16px root)", `${near / 16}rem`],
      ],
      table: {
        caption: "Scale around it",
        head: ["Step", "px", "rem"],
        rows: steps.map((v) => [`${v / g} × ${g}`, `${v}`, `${v / 16}`]),
      },
    };
  },
  examples: [
    {
      name: "30px on an 8px grid",
      input: null,
      expect: (o) => o.primary.value === "32px" && o.rows![0]![1] === "24px" && o.rows![2]![1] === "2rem",
    },
    {
      name: "edge: 4px grid, already on it",
      input: null,
      opts: { value: 12, grid: "4" },
      expect: (o) => o.primary.value === "12px" && o.table!.rows[0]![1] === "0",
    },
    { name: "invalid: negative", input: null, opts: { value: -1 }, error: "0 to 10,000" },
  ],
};
export default def;
