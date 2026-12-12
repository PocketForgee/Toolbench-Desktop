import { ToolError, type CalcResult, type ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { base: number; kind: "linear" | "tshirt" | "fibonacci"; steps: number };

export function spacing(base: number, kind: Opt["kind"], n: number): [name: string, px: number][] {
  if (kind === "fibonacci") {
    const f = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233];
    return f.slice(0, n).map((m, i) => [String(i + 1), (base / 2) * m]);
  }
  if (kind === "tshirt") {
    const names = ["3xs", "2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl"];
    const mult = [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24];
    return names.slice(0, n).map((nm, i) => [nm, base * mult[i]!]);
  }
  return Array.from({ length: n }, (_, i) => [String(i + 1), base * (i + 1)]);
}

const def: ToolDef<null, CalcResult, Opt> = {
  id: "spacing-calculator",
  name: "Spacing Calculator",
  category: "Design",
  template: "calculator",
  keywords: [
    "spacing scale",
    "8pt grid",
    "4px grid",
    "margin padding scale",
    "design tokens spacing",
    "spacing system",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "A spacing scale for margins, padding and gaps from one base unit (4 or 8 px grids are the usual), as steps, t-shirt sizes or Fibonacci, in px and rem.",
  options: {
    defaults: { base: 8, kind: "tshirt", steps: 10 },
    fields: [
      { key: "base", label: "Base unit", type: "number", min: 1, max: 64, unit: "px" },
      {
        key: "kind",
        label: "Scale",
        type: "segmented",
        choices: [
          ["linear", "Steps"],
          ["tshirt", "T-shirt"],
          ["fibonacci", "Fibonacci"],
        ],
      },
      { key: "steps", label: "Sizes", type: "slider", min: 3, max: 12 },
    ],
  },
  async run(_, o) {
    const base = Number(o.base);
    if (!(base >= 1 && base <= 64)) throw new ToolError("Pick a base unit from 1 to 64 px.");
    const kind = o.kind === "linear" || o.kind === "fibonacci" ? o.kind : "tshirt";
    const rows = spacing(base, kind, int(o.steps, 3, 12, 10));
    const r = (px: number) => `${+(px / 16).toFixed(4)}rem`;
    return {
      primary: { label: "Scale", value: `${rows.length} sizes on a ${base}px grid` },
      rows: [["CSS", rows.map(([n, px]) => `--space-${n}: ${r(px)};`).join(" ")]],
      table: {
        caption: "Spacing tokens",
        head: ["Token", "px", "rem"],
        rows: rows.map(([n, px]) => [`space-${n}`, String(+px.toFixed(2)), r(px)]),
      },
    };
  },
  examples: [
    {
      name: "t-shirt sizes on an 8px grid",
      input: null,
      expect: (r) =>
        r.table!.rows[2]!.join() === "space-xs,8,0.5rem" &&
        r.table!.rows[9]!.join() === "space-4xl,96,6rem" &&
        r.table!.rows.length === 10,
    },
    {
      name: "edge: Fibonacci on 4px",
      input: null,
      opts: { base: 4, kind: "fibonacci", steps: 6 },
      expect: (r) => r.table!.rows.map((x) => x[1]).join() === "2,4,6,10,16,26",
    },
    {
      name: "edge: linear CSS line",
      input: null,
      opts: { kind: "linear", steps: 3 },
      expect: (r) => r.rows![0]![1] === "--space-1: 0.5rem; --space-2: 1rem; --space-3: 1.5rem;",
    },
    { name: "invalid: zero base", input: null, opts: { base: 0 }, error: "1 to 64" },
  ],
};
export default def;
