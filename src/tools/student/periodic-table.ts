import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { ELEMENTS } from "../_lib/elements";

type Opt = { find: string; kind: string };

const KINDS = ["all", ...new Set(ELEMENTS.map((e) => e.kind))];

// Data from PubChem (public domain). Look up by symbol, name or number, or list a family of elements.
const def = calc<Opt>({
  id: "periodic-table",
  name: "Periodic Table",
  category: "Student",
  keywords: [
    "periodic table",
    "element lookup",
    "atomic number",
    "atomic mass",
    "electron configuration",
    "chemical elements",
  ],
  about:
    "All 118 elements: look one up by symbol, name or atomic number for its mass, electron configuration, electronegativity, state, melting and boiling points; or list a whole family.",
  options: {
    defaults: { find: "Fe", kind: "all" },
    fields: [
      { key: "find", label: "Symbol, name or number (empty lists them)", type: "text", placeholder: "Fe, iron or 26" },
      {
        key: "kind",
        label: "List",
        type: "select",
        choices: KINDS.map((k) => [k, k === "all" ? "All elements" : k]),
        when: (o) => !String(o.find ?? "").trim(),
      },
    ],
  },
  async run(_, o) {
    const q = String(o.find ?? "")
      .trim()
      .toLowerCase();
    if (q) {
      const e =
        ELEMENTS.find((x) => x.sym.toLowerCase() === q || x.name.toLowerCase() === q || String(x.z) === q) ??
        ELEMENTS.find((x) => x.name.toLowerCase().startsWith(q));
      if (!e)
        throw new ToolError(
          `No element "${String(o.find).slice(0, 20)}". Try a symbol like Na, a name like sodium, or a number 1–118.`,
        );
      const k = (v: string, unit = "") => (v ? `${v}${unit}` : "unknown");
      const c = (kel: string) => (kel ? `${(+kel - 273.15).toFixed(2)} °C (${kel} K)` : "unknown");
      return {
        primary: { label: `${e.z} · ${e.name}`, value: e.sym },
        rows: [
          ["Atomic weight", String(e.mass)],
          ["Electron configuration", e.config],
          ["Group, period", `${e.group ?? (e.z < 90 ? "lanthanide" : "actinide")}, ${e.period}`],
          ["Kind", e.kind],
          ["State at 20 °C", e.state.replace("~", "expected ")],
          ["Electronegativity (Pauling)", k(e.en)],
          ["Melting point", c(e.melt)],
          ["Boiling point", c(e.boil)],
          ["Density", k(e.density, " g/cm³")],
          ["Discovered", e.year],
        ],
      };
    }
    if (!KINDS.includes(o.kind)) throw new ToolError("Pick a family of elements.");
    const list = ELEMENTS.filter((e) => o.kind === "all" || e.kind === o.kind);
    return {
      primary: { label: o.kind === "all" ? "elements" : o.kind, value: String(list.length) },
      table: {
        caption: "Elements",
        head: ["No.", "Symbol", "Name", "Weight", "Group", "Period"],
        rows: list.map((e) => [
          String(e.z),
          e.sym,
          e.name,
          String(e.mass),
          e.group === null ? "f" : String(e.group),
          String(e.period),
        ]),
      },
    };
  },
  examples: [
    {
      name: "iron",
      input: null,
      expect: (o) =>
        o.primary.value === "Fe" && row(o, "Group, period") === "8, 4" && row(o, "Atomic weight")!.startsWith("55.8"),
    },
    {
      name: "by number: gold",
      input: null,
      opts: { find: "79" },
      expect: (o) => o.primary.value === "Au" && row(o, "Group, period") === "11, 6",
    },
    {
      name: "noble gases",
      input: null,
      opts: { find: "", kind: "Noble gas" },
      expect: (o) => o.table!.rows.map((r) => r[1]).join() === "He,Ne,Ar,Kr,Xe,Rn,Og",
    },
    {
      name: "edge: lanthanide and a name start",
      input: null,
      opts: { find: "europ" },
      expect: (o) => o.primary.value === "Eu" && row(o, "Group, period") === "lanthanide, 6",
    },
    { name: "invalid: unknown", input: null, opts: { find: "Xx" }, error: "No element" },
  ],
});
export default def;
