import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { BY_SYMBOL, molarMass, parseFormula } from "../_lib/elements";

type Opt = { formula: string; grams: number };

// M = Σ atomic weight × count, with PubChem's abridged standard weights (Cu 63.55, S 32.07, Ca 40.08). Checks:
// H2O 18.015, Ca(OH)2 74.094, CuSO4·5H2O 249.691.
const def = calc<Opt>({
  id: "molar-mass-calculator",
  name: "Molar Mass Calculator",
  category: "Student",
  keywords: [
    "molar mass calculator",
    "molecular weight",
    "formula mass",
    "grams to moles",
    "percent composition",
    "mole calculator",
  ],
  about:
    "Molar mass of any formula, brackets and hydrates included (Ca(OH)2, CuSO4·5H2O), with each element's share by mass, and grams to moles and molecules.",
  options: {
    defaults: { formula: "CuSO4·5H2O", grams: 10 },
    fields: [
      { key: "formula", label: "Formula", type: "text", placeholder: "H2SO4, Ca(OH)2, CuSO4·5H2O" },
      { key: "grams", label: "Grams (for moles)", type: "number", min: 0, max: 1e9, step: 0.001 },
    ],
  },
  async run(_, o) {
    const f = parseFormula(String(o.formula ?? ""));
    const M = molarMass(f);
    if (!Number.isFinite(M) || M <= 0) throw new ToolError("That formula has no mass.");
    const g = num(o.grams, "Grams", 0, 1e9);
    const mol = g / M;
    return {
      primary: { label: "g/mol", value: M.toFixed(3) },
      rows: [
        [`${g} g is`, `${mol.toPrecision(4)} mol`],
        ["Molecules (or formula units)", (mol * 6.02214076e23).toExponential(3).replace("e+", " × 10^")],
        ["Atoms in one formula", String([...f.values()].reduce((a, n) => a + n, 0))],
      ],
      table: {
        caption: "Composition by mass",
        head: ["Element", "Atoms", "Mass", "Share"],
        rows: [...f].map(([e, n]) => {
          const m = BY_SYMBOL.get(e)!.mass * n;
          return [`${BY_SYMBOL.get(e)!.name} (${e})`, String(n), m.toFixed(3), `${((m / M) * 100).toFixed(2)}%`];
        }),
      },
    };
  },
  examples: [
    {
      name: "copper sulfate pentahydrate",
      input: null,
      expect: (o) => o.primary.value === "249.691" && row(o, "10 g is") === "0.04005 mol",
    },
    {
      name: "water",
      input: null,
      opts: { formula: "H2O", grams: 18.015 },
      expect: (o) => o.primary.value === "18.015" && o.table!.rows[1]![3] === "88.81%",
    },
    { name: "edge: brackets", input: null, opts: { formula: "Ca(OH)2" }, expect: (o) => o.primary.value === "74.094" },
    { name: "invalid: not an element", input: null, opts: { formula: "Xy2" }, error: "isn't an element" },
    { name: "invalid: lowercase", input: null, opts: { formula: "h2o" }, error: "can't be read" },
  ],
});
export default def;
