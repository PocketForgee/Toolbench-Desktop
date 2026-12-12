import { ToolError } from "../../core/types";
import { calc } from "../_lib/calc";
import { mathjs, run, show } from "../_lib/mathx";
import { add, div, evaluate, fracText, mul, Q, sub } from "../_lib/rational";

type Opt = { a: string; b: string; op: string; n: number };
type M = Q[][];

/** "1 2; 3 4" or one row per line, entries split by spaces or commas; fractions and decimals are exact. */
export function matrix(text: string, name: string): M {
  const rows = String(text ?? "")
    .split(/\n|;/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) =>
      r
        .replace(/^\[|\]$/g, "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((x) => {
          try {
            return evaluate(x);
          } catch {
            throw new ToolError(`Matrix ${name}: "${x.slice(0, 12)}" isn't a number.`);
          }
        }),
    );
  if (!rows.length) throw new ToolError(`Type matrix ${name}, one row per line.`);
  if (rows.length > 8 || rows.some((r) => r.length > 8)) throw new ToolError(`Matrix ${name}: up to 8 × 8.`);
  if (rows.some((r) => r.length !== rows[0]!.length))
    throw new ToolError(`Matrix ${name}: every row needs the same number of entries.`);
  return rows;
}
const zero = Q(0n);
const one = Q(1n);
const identity = (n: number): M =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => (i === j ? one : zero)));
const T = (a: M): M => a[0]!.map((_, j) => a.map((r) => r[j]!));
function times(a: M, b: M): M {
  if (a[0]!.length !== b.length)
    throw new ToolError(`A × B needs A's columns (${a[0]!.length}) to match B's rows (${b.length}).`);
  return a.map((r) => b[0]!.map((_, j) => r.reduce((s, x, k) => add(s, mul(x, b[k]![j]!)), zero)));
}
/** Row-reduced echelon form, the rank, and the determinant (for square input). */
export function reduce(a: M) {
  const m = a.map((r) => [...r]);
  let det = one;
  let r = 0;
  const cols = m[0]!.length;
  for (let c = 0; c < cols && r < m.length; c++) {
    const p = m.findIndex((row, i) => i >= r && row[c]!.p !== 0n);
    if (p < 0) {
      det = zero;
      continue;
    }
    if (p !== r) {
      [m[r], m[p]] = [m[p]!, m[r]!];
      det = Q(-det.p, det.q);
    }
    const piv = m[r]![c]!;
    det = mul(det, piv);
    m[r] = m[r]!.map((v) => div(v, piv));
    for (let i = 0; i < m.length; i++)
      if (i !== r && m[i]![c]!.p !== 0n) {
        const k = m[i]![c]!;
        m[i] = m[i]!.map((v, j) => sub(v, mul(k, m[r]![j]!)));
      }
    r++;
  }
  return { rref: m, rank: r, det: r < m.length ? zero : det };
}
function inverse(a: M): M {
  const n = a.length;
  if (n !== a[0]!.length) throw new ToolError("Only a square matrix has an inverse.");
  const { rref, rank } = reduce(a.map((r, i) => [...r, ...identity(n)[i]!]));
  if (rank < n || rref.some((row, i) => row[i]!.p === 0n))
    throw new ToolError("This matrix has no inverse: its determinant is 0.");
  return rref.map((r) => r.slice(n));
}

const cell = (x: Q) => fracText(x).replace("-", "−");
const out = (label: string, m: M) => ({
  primary: { label, value: `${m.length} × ${m[0]!.length} matrix` },
  table: { caption: label, head: m[0]!.map((_, j) => `c${j + 1}`), rows: m.map((r) => r.map(cell)) },
});

// Exact arithmetic with fractions, so inverses come out as 1/3 rather than 0.333…; eigenvalues are numeric (mathjs).
// Checks: det [[2, 1], [5, 3]] = 1, inverse [[3, −1], [−5, 2]]; det of the 3 × 3 [[6,1,1],[4,−2,5],[2,8,7]] = −306.
const def = calc<Opt>({
  id: "matrix-calculator",
  name: "Matrix Calculator",
  category: "Math",
  keywords: ["matrix calculator", "determinant", "inverse matrix", "matrix multiplication", "rref", "eigenvalues"],
  about:
    "Determinant, inverse, transpose, rank, row-reduced form, trace, powers and eigenvalues of a matrix up to 8 × 8, plus A + B, A − B and A × B. Fractions stay exact.",
  options: {
    defaults: { a: "6 1 1\n4 -2 5\n2 8 7", b: "1 0 0\n0 1 0\n0 0 1", op: "det", n: 2 },
    fields: [
      {
        key: "op",
        label: "Calculate",
        type: "select",
        choices: [
          ["det", "Determinant of A"],
          ["inv", "Inverse of A"],
          ["t", "Transpose of A"],
          ["rank", "Rank of A"],
          ["rref", "Row-reduced form of A"],
          ["trace", "Trace of A"],
          ["pow", "A to a power"],
          ["eig", "Eigenvalues of A"],
          ["add", "A + B"],
          ["sub", "A − B"],
          ["mul", "A × B"],
        ],
      },
      { key: "a", label: "Matrix A, one row per line", type: "text", multiline: true },
      {
        key: "b",
        label: "Matrix B",
        type: "text",
        multiline: true,
        when: (o) => ["add", "sub", "mul"].includes(String(o.op)),
      },
      { key: "n", label: "Power", type: "number", min: -10, max: 20, step: 1, when: (o) => o.op === "pow" },
    ],
  },
  async run(_, o) {
    const a = matrix(o.a, "A");
    const square = a.length === a[0]!.length;
    const needSquare = () => {
      if (!square) throw new ToolError(`That needs a square matrix; A is ${a.length} × ${a[0]!.length}.`);
    };
    switch (o.op) {
      case "det":
        needSquare();
        return { primary: { label: "determinant", value: cell(reduce(a).det) } };
      case "inv":
        return out("A⁻¹", inverse(a));
      case "t":
        return out("Aᵀ", T(a));
      case "rank":
        return { primary: { label: "rank", value: String(reduce(a).rank) } };
      case "rref":
        return out("row-reduced A", reduce(a).rref);
      case "trace":
        needSquare();
        return { primary: { label: "trace", value: cell(a.reduce((s, r, i) => add(s, r[i]!), zero)) } };
      case "pow": {
        needSquare();
        const n = o.n;
        if (typeof n !== "number" || !Number.isInteger(n) || n < -10 || n > 20)
          throw new ToolError("The power must be a whole number from −10 to 20.");
        let base = n < 0 ? inverse(a) : a;
        let r = identity(a.length);
        for (let k = Math.abs(n); k > 0; k >>= 1) {
          if (k & 1) r = times(r, base);
          base = times(base, base);
        }
        return out(`A^${n}`, r);
      }
      case "eig": {
        needSquare();
        const m = mathjs();
        const vals = run(
          () =>
            (m.eigs(a.map((r) => r.map((x) => Number(x.p) / Number(x.q)))) as unknown as { values: unknown }).values,
        );
        const list = (m.flatten(vals as never) as unknown as { valueOf(): unknown[] }).valueOf() as unknown[];
        return { primary: { label: "eigenvalues", value: list.map((v) => show(m, v, 10)).join(", ") } };
      }
      case "add":
      case "sub": {
        const b = matrix(o.b, "B");
        if (a.length !== b.length || a[0]!.length !== b[0]!.length)
          throw new ToolError("A and B must be the same size to add or subtract.");
        return out(
          o.op === "add" ? "A + B" : "A − B",
          a.map((r, i) => r.map((x, j) => (o.op === "add" ? add : sub)(x, b[i]![j]!))),
        );
      }
      case "mul":
        return out("A × B", times(a, matrix(o.b, "B")));
      default:
        throw new ToolError("Pick what to calculate.");
    }
  },
  examples: [
    { name: "3 × 3 determinant", input: null, expect: (o) => o.primary.value === "−306" },
    {
      name: "inverse with fractions",
      input: null,
      opts: { op: "inv", a: "2 1\n5 3" },
      expect: (o) => o.table!.rows.map((r) => r.join(" ")).join(" | ") === "3 −1 | −5 2",
    },
    {
      name: "inverse, not whole",
      input: null,
      opts: { op: "inv", a: "1 2\n3 4" },
      expect: (o) => o.table!.rows.map((r) => r.join(" ")).join(" | ") === "−2 1 | 3/2 −1/2",
    },
    {
      name: "product",
      input: null,
      opts: { op: "mul", a: "1 2 3", b: "4\n5\n6" },
      expect: (o) => o.table!.rows[0]![0] === "32",
    },
    { name: "eigenvalues", input: null, opts: { op: "eig", a: "2 0\n0 3" }, expect: (o) => o.primary.value === "2, 3" },
    {
      name: "edge: rank of a singular matrix",
      input: null,
      opts: { op: "rank", a: "1 2\n2 4" },
      expect: (o) => o.primary.value === "1",
    },
    { name: "invalid: singular inverse", input: null, opts: { op: "inv", a: "1 2\n2 4" }, error: "no inverse" },
  ],
});
export default def;
