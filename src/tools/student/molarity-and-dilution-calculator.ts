import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { molarMass, parseFormula } from "../_lib/elements";

type Opt = {
  mode: string;
  formula: string;
  mass: number;
  volume: number;
  molarity: number;
  c1: number;
  v1: number;
  c2: number;
  v2: number;
};

/** Molar mass from a formula or a number typed in. */
const mm = (s: string) => (/^\d+(\.\d+)?$/.test(s.trim()) ? +s : molarMass(parseFormula(s)));

// M = n ÷ V; mass = M × V × molar mass; C1V1 = C2V2 (leave one at 0 to solve for it). Checks: 5.844 g NaCl in 250 mL
// → 0.4000 M; 0.5 M NaCl × 250 mL → 7.305 g; 1 M × V1 = 0.1 M × 250 mL → V1 25 mL, add 225 mL water.
const def = calc<Opt>({
  id: "molarity-and-dilution-calculator",
  name: "Molarity & Dilution Calculator",
  category: "Student",
  keywords: [
    "molarity calculator",
    "dilution calculator",
    "c1v1 c2v2",
    "make a solution",
    "mass to molarity",
    "stock solution",
  ],
  about:
    "Molarity from mass and volume, the mass to weigh for a target molarity, or a dilution with C1V1 = C2V2, using a formula (NaCl) or a molar mass.",
  options: {
    defaults: {
      mode: "molarity",
      formula: "NaCl",
      mass: 5.844,
      volume: 250,
      molarity: 0.5,
      c1: 1,
      v1: 0,
      c2: 0.1,
      v2: 250,
    },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["molarity", "Molarity"],
          ["mass", "Mass to weigh"],
          ["dilute", "Dilution"],
        ],
      },
      { key: "formula", label: "Formula or molar mass (g/mol)", type: "text", when: (o) => o.mode !== "dilute" },
      {
        key: "mass",
        label: "Mass",
        type: "number",
        min: 0,
        max: 1e7,
        step: 0.001,
        unit: "g",
        when: (o) => o.mode === "molarity",
      },
      {
        key: "molarity",
        label: "Target molarity",
        type: "number",
        min: 0,
        max: 100,
        step: 0.001,
        unit: "M",
        when: (o) => o.mode === "mass",
      },
      {
        key: "volume",
        label: "Volume",
        type: "number",
        min: 0.001,
        max: 1e7,
        step: 0.1,
        unit: "mL",
        when: (o) => o.mode !== "dilute",
      },
      {
        key: "c1",
        label: "Stock concentration C1 (0 to find)",
        type: "number",
        min: 0,
        max: 1e6,
        when: (o) => o.mode === "dilute",
      },
      {
        key: "v1",
        label: "Stock volume V1, mL (0 to find)",
        type: "number",
        min: 0,
        max: 1e7,
        when: (o) => o.mode === "dilute",
      },
      {
        key: "c2",
        label: "Final concentration C2 (0 to find)",
        type: "number",
        min: 0,
        max: 1e6,
        when: (o) => o.mode === "dilute",
      },
      {
        key: "v2",
        label: "Final volume V2, mL (0 to find)",
        type: "number",
        min: 0,
        max: 1e7,
        when: (o) => o.mode === "dilute",
      },
    ],
  },
  async run(_, o) {
    if (o.mode === "dilute") {
      const v = [num(o.c1, "C1", 0, 1e6), num(o.v1, "V1", 0, 1e7), num(o.c2, "C2", 0, 1e6), num(o.v2, "V2", 0, 1e7)];
      const zero = v.map((x, i) => (x === 0 ? i : -1)).filter((i) => i >= 0);
      if (zero.length !== 1) throw new ToolError("Fill in three of C1, V1, C2 and V2 and leave the one to find at 0.");
      const [c1, v1, c2, v2] = v as [number, number, number, number];
      const ans = [(c2 * v2) / v1, (c2 * v2) / c1, (c1 * v1) / v2, (c1 * v1) / c2];
      const k = zero[0]!;
      const all = v.map((x, i) => (i === k ? ans[k]! : x)) as [number, number, number, number];
      if (all[2] > all[0]) throw new ToolError("Diluting can't make a solution stronger than the stock.");
      return {
        primary: { label: ["C1", "V1", "C2", "V2"][k]!, value: `${+ans[k]!.toPrecision(4)}${k % 2 ? " mL" : ""}` },
        rows: [
          ["Take stock", `${+all[1].toPrecision(4)} mL`],
          ["Add solvent", `${+(all[3] - all[1]).toPrecision(4)} mL`],
          ["Dilution factor", `${+(all[0] / all[2]).toPrecision(4)}×`],
        ],
      };
    }
    const M = mm(String(o.formula ?? ""));
    if (!(M > 0)) throw new ToolError("Give a formula or a molar mass above 0.");
    const L = num(o.volume, "Volume", 0.001, 1e7) / 1000;
    if (o.mode === "mass") {
      const c = num(o.molarity, "Molarity", 0, 100);
      return {
        primary: { label: "weigh out", value: `${(c * L * M).toFixed(3)} g` },
        rows: [
          ["Moles", `${(c * L).toPrecision(4)} mol`],
          ["Molar mass", `${M.toFixed(3)} g/mol`],
        ],
        note: "Dissolve, then make up to the full volume in a volumetric flask.",
      };
    }
    const n = num(o.mass, "Mass", 0, 1e7) / M;
    return {
      primary: { label: "molarity", value: `${(n / L).toFixed(4)} M` },
      rows: [
        ["Moles", `${n.toPrecision(4)} mol`],
        ["Millimolar", `${((n / L) * 1000).toPrecision(4)} mM`],
        ["Molar mass", `${M.toFixed(3)} g/mol`],
      ],
    };
  },
  examples: [
    { name: "salt solution", input: null, expect: (o) => o.primary.value === "0.4000 M" },
    { name: "mass to weigh", input: null, opts: { mode: "mass" }, expect: (o) => o.primary.value === "7.305 g" },
    {
      name: "dilution",
      input: null,
      opts: { mode: "dilute" },
      expect: (o) =>
        o.primary.value === "25 mL" && row(o, "Add solvent") === "225 mL" && row(o, "Dilution factor") === "10×",
    },
    {
      name: "edge: molar mass typed",
      input: null,
      opts: { formula: "58.44" },
      expect: (o) => o.primary.value === "0.4000 M",
    },
    { name: "invalid: two unknowns", input: null, opts: { mode: "dilute", c2: 0 }, error: "leave the one to find" },
  ],
});
export default def;
