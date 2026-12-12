import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { a: string; b: string };

const f = (x: number) => (Math.abs(x) < 1e-12 ? "0" : String(+x.toPrecision(10)).replace("-", "−"));
const vec = (v: number[]) => `(${v.map(f).join(", ")})`;
function parse(text: string, name: string) {
  const parts = String(text ?? "")
    .replace(/[()[\]<>⟨⟩]/g, " ")
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (parts.length < 2 || parts.length > 10) throw new ToolError(`Vector ${name} needs 2 to 10 numbers, like 1, 2, 3.`);
  return parts.map((p) => {
    const n = Number(p.replace("−", "-"));
    if (!Number.isFinite(n) || Math.abs(n) > 1e15)
      throw new ToolError(`Vector ${name}: "${p.slice(0, 12)}" isn't a number.`);
    return n;
  });
}

// Everything at once for two vectors of the same size. The cross product is for 3D (2D vectors get a z of 0).
// Checks: A (1, 2, 3), B (4, 5, 6): A·B 32, A×B (−3, 6, −3), |A| 3.741657387, angle 12.93315449°.
const def = calc<Opt>({
  id: "vector-calculator",
  name: "Vector Calculator",
  category: "Math",
  keywords: [
    "vector calculator",
    "dot product",
    "cross product",
    "vector magnitude",
    "angle between vectors",
    "vector projection",
  ],
  about:
    "Length, unit vector, sum, difference, dot and cross product, the angle between them and the projection of A on B, for two vectors of 2 to 10 numbers.",
  options: {
    defaults: { a: "1, 2, 3", b: "4, 5, 6" },
    fields: [
      { key: "a", label: "Vector A", type: "text", placeholder: "1, 2, 3" },
      { key: "b", label: "Vector B", type: "text", placeholder: "4, 5, 6" },
    ],
  },
  async run(_, o) {
    const a = parse(o.a, "A");
    const b = parse(o.b, "B");
    if (a.length !== b.length) throw new ToolError(`A has ${a.length} numbers and B has ${b.length}: they must match.`);
    const dot = a.reduce((s, x, i) => s + x * b[i]!, 0);
    const len = (v: number[]) => Math.hypot(...v);
    const [la, lb] = [len(a), len(b)];
    const rows: [string, string][] = [
      ["|A|", f(la)],
      ["|B|", f(lb)],
      ["A + B", vec(a.map((x, i) => x + b[i]!))],
      ["A − B", vec(a.map((x, i) => x - b[i]!))],
    ];
    if (a.length <= 3) {
      const [a3, b3] = [[...a, 0, 0].slice(0, 3), [...b, 0, 0].slice(0, 3)] as [number[], number[]];
      const c = [
        a3[1]! * b3[2]! - a3[2]! * b3[1]!,
        a3[2]! * b3[0]! - a3[0]! * b3[2]!,
        a3[0]! * b3[1]! - a3[1]! * b3[0]!,
      ];
      rows.push(["A × B", a.length === 2 ? `${vec(c)} (z only, as 2D vectors lie flat)` : vec(c)]);
    }
    if (la && lb) {
      const cos = Math.max(-1, Math.min(1, dot / (la * lb)));
      rows.push(["Angle", `${f((Math.acos(cos) * 180) / Math.PI)}° (${f(Math.acos(cos))} rad)`]);
      rows.push(["Projection of A on B", vec(b.map((x) => (x * dot) / (lb * lb)))]);
    }
    if (la) rows.push(["Unit A", vec(a.map((x) => x / la))]);
    return {
      primary: { label: "A · B", value: f(dot) },
      rows,
      note: dot === 0 && la && lb ? "A · B is 0: the vectors are at right angles." : undefined,
    };
  },
  examples: [
    {
      name: "3D",
      input: null,
      expect: (o) =>
        o.primary.value === "32" &&
        row(o, "A × B") === "(−3, 6, −3)" &&
        row(o, "|A|") === "3.741657387" &&
        row(o, "Angle")!.startsWith("12.93315449°"),
    },
    {
      name: "2D at right angles",
      input: null,
      opts: { a: "3, 0", b: "0, 4" },
      expect: (o) => o.primary.value === "0" && row(o, "Angle")!.startsWith("90°") && o.note!.includes("right angles"),
    },
    {
      name: "projection",
      input: null,
      opts: { a: "2, 3", b: "1, 0" },
      expect: (o) => row(o, "Projection of A on B") === "(2, 0)",
    },
    {
      name: "edge: 4D has no cross product",
      input: null,
      opts: { a: "1 2 3 4", b: "4 3 2 1" },
      expect: (o) => o.primary.value === "20" && row(o, "A × B") === undefined,
    },
    { name: "invalid: sizes differ", input: null, opts: { b: "1, 2" }, error: "must match" },
  ],
});
export default def;
