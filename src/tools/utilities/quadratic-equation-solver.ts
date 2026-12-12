import { fmtSig, MINUS } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { a: number; b: number; c: number };

/** Roots of ax² + bx + c. Uses q = −(b + sign(b)√D)/2 so a tiny root never loses digits (Numerical Recipes §5.6). */
export function quadratic(a: number, b: number, c: number) {
  const D = b * b - 4 * a * c;
  if (D >= 0) {
    const q = -(b + (b >= 0 ? 1 : -1) * Math.sqrt(D)) / 2;
    const r1 = q / a;
    const r2 = q !== 0 ? c / q : -b / (2 * a);
    return { D, real: [r1, r2].sort((x, y) => x - y) as [number, number] };
  }
  return { D, re: -b / (2 * a), im: Math.sqrt(-D) / (2 * Math.abs(a)) };
}

const def = calc<Opt>({
  id: "quadratic-equation-solver",
  name: "Quadratic Equation Solver",
  category: "Utilities",
  keywords: ["quadratic equation", "ax2+bx+c", "roots", "discriminant", "quadratic formula", "complex roots"],
  about: "Solves ax² + bx + c = 0: real or complex roots, the discriminant and the vertex of the parabola.",
  options: {
    defaults: { a: 1, b: -3, c: 2 },
    fields: [
      { key: "a", label: "a", type: "number" },
      { key: "b", label: "b", type: "number" },
      { key: "c", label: "c", type: "number" },
    ],
  },
  async run(_, { a, b, c }) {
    if (![a, b, c].every(Number.isFinite)) throw new ToolError("Enter a, b and c.");
    if (a === 0) {
      if (b === 0) throw new ToolError(c === 0 ? "0 = 0: every x works." : "No x works: a and b are 0.");
      return { primary: { label: "a is 0, so it's linear: x = −c ÷ b", value: `x = ${fmtSig(-c / b)}` } };
    }
    const r = quadratic(a, b, c);
    const vertex = `(${fmtSig(-b / (2 * a))}, ${fmtSig(c - (b * b) / (4 * a))})`;
    if (r.real) {
      const [x1, x2] = r.real;
      return {
        primary: {
          label: r.D === 0 ? "one repeated root" : "two real roots",
          value: r.D === 0 ? `x = ${fmtSig(x1)}` : `x = ${fmtSig(x1)}, ${fmtSig(x2)}`,
        },
        rows: [
          ["Discriminant b² − 4ac", fmtSig(r.D)],
          ["Vertex", vertex],
        ],
      };
    }
    const im = fmtSig(r.im!);
    return {
      primary: { label: "two complex roots", value: `x = ${fmtSig(r.re!)} ± ${im}i` },
      rows: [
        ["Discriminant b² − 4ac", fmtSig(r.D)],
        ["Vertex", vertex],
        ["Roots", `${fmtSig(r.re!)} + ${im}i and ${fmtSig(r.re!)} ${MINUS} ${im}i`],
      ],
    };
  },
  examples: [
    {
      name: "x² − 3x + 2: x = 1, 2",
      input: null,
      expect: (o) => o.primary.value === "x = 1, 2" && row(o, "Discriminant b² − 4ac") === "1",
    },
    {
      name: "x² + 2x + 5: −1 ± 2i",
      input: null,
      opts: { a: 1, b: 2, c: 5 },
      expect: (o) => o.primary.value === "x = −1 ± 2i",
    },
    {
      name: "edge: tiny root keeps its digits",
      input: null,
      opts: { a: 1, b: 1e8, c: 1 },
      expect: (o) => o.primary.value === "x = −100,000,000, −1 × 10⁻⁸",
    },
    { name: "invalid: a = b = 0, c ≠ 0", input: null, opts: { a: 0, b: 0, c: 1 }, error: "No x works" },
  ],
});
export default def;
