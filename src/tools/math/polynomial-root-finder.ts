import { ToolError, type ToolDef } from "../../core/types";
import { parse, sides, toQ, unknowns } from "../_lib/algebra";
import { mathjs, run } from "../_lib/mathx";
import { gcd } from "../_lib/num";
import { fracText, Q } from "../_lib/rational";

type Opt = Record<string, never>;
type C = [re: number, im: number];

const abs = (a: bigint) => (a < 0n ? -a : a);
const fmt = (x: number) => String(+x.toPrecision(10)).replace("-", "−");

/** Positive divisors of n (n ≤ 10^12), or null when there would be too many to try. */
function divisors(n: bigint): bigint[] | null {
  n = abs(n);
  if (n > 1_000_000_000_000n) return null;
  const out: bigint[] = [];
  for (let d = 1n; d * d <= n; d++)
    if (n % d === 0n) {
      out.push(d);
      if (d * d !== n) out.push(n / d);
    }
  return out;
}
/** Integer coefficients (ascending) divided by x − p/q, if it is a root: synthetic division by qx − p. */
function divide(c: bigint[], p: bigint, q: bigint): bigint[] | null {
  // Evaluate q^n·P(p/q) with Horner on integers; zero means p/q is a root.
  const n = c.length - 1;
  let acc = 0n;
  for (let i = n; i >= 0; i--) acc = acc * p + c[i]! * q ** BigInt(n - i);
  if (acc !== 0n) return null;
  // P(x) = (qx − p)·R(x): solve from the top coefficient down.
  const r: bigint[] = new Array(n).fill(0n);
  let carry = 0n;
  for (let i = n; i >= 1; i--) {
    const v = c[i]! + carry;
    if (v % q !== 0n) return null;
    r[i - 1] = v / q;
    carry = r[i - 1]! * p;
  }
  return r;
}

/** All complex roots of a polynomial with float coefficients (ascending), by Durand–Kerner then Newton. */
function numericRoots(c: number[]): C[] {
  const n = c.length - 1;
  const a = c.map((x) => x / c[n]!);
  const mul = (x: C, y: C): C => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
  const sub = (x: C, y: C): C => [x[0] - y[0], x[1] - y[1]];
  const divC = (x: C, y: C): C => {
    const d = y[0] * y[0] + y[1] * y[1] || 1e-300;
    return [(x[0] * y[0] + x[1] * y[1]) / d, (x[1] * y[0] - x[0] * y[1]) / d];
  };
  const P = (z: C): C => a.reduceRight<C>((acc, k) => [mul(acc, z)[0] + k, mul(acc, z)[1]], [0, 0]);
  const R = 1 + Math.max(...a.slice(0, n).map(Math.abs));
  let z: C[] = Array.from({ length: n }, (_, k) => [
    R * 0.9 * Math.cos((2 * Math.PI * k) / n + 0.4),
    R * 0.9 * Math.sin((2 * Math.PI * k) / n + 0.4),
  ]);
  for (let it = 0; it < 500; it++) {
    let moved = 0;
    z = z.map((zi, i) => {
      const den = z.reduce<C>((acc, zj, j) => (i === j ? acc : mul(acc, sub(zi, zj))), [1, 0]);
      const step = divC(P(zi), den);
      moved = Math.max(moved, Math.hypot(...step));
      return sub(zi, step);
    });
    if (moved < 1e-14 * R) break;
  }
  return z.map(([re, im]) => [re, Math.abs(im) < 1e-9 * Math.max(1, Math.abs(re)) ? 0 : im]);
}

/** Roots of a quadratic with integer coefficients (a ≠ 0), exactly: (−b ± k√r)/2a. */
function quadratic(c: bigint, b: bigint, a: bigint, v: string): string[] {
  let D = b * b - 4n * a * c;
  const neg = D < 0n;
  D = abs(D);
  let k = 1n;
  let r = D;
  for (let f = 2n; f * f <= r; f++)
    while (r % (f * f) === 0n) {
      r /= f * f;
      k *= f;
    }
  let [B, K, A] = [-b, k, 2n * a];
  if (A < 0n) [B, A] = [-B, -A];
  const g = gcd(gcd(abs(B), K), A) || 1n;
  [B, K, A] = [B / g, K / g, A / g];
  const sq = r === 1n ? `${K}` : `${K === 1n ? "" : K}√${r}`;
  const dv = Number(-b) / Number(2n * a);
  const dw = Math.sqrt(Number(D)) / Math.abs(Number(2n * a));
  if (neg) {
    const re = B === 0n ? "" : `${fracText(Q(B, A)).replace("-", "−")} `;
    const im = A === 1n ? `${sq}i` : `(${sq}/${A})i`;
    return [`${v} = ${re}${re ? "± " : "±"}${im} ≈ ${fmt(dv)} ± ${fmt(dw)}i`];
  }
  const top = B === 0n ? `±${sq}` : `${String(B).replace("-", "−")} ± ${sq}`;
  return [`${v} = ${A === 1n ? top : `(${top})/${A}`} ≈ ${fmt(dv + dw)}, ${fmt(dv - dw)}`];
}

// Exact rational roots first (rational root theorem on integer coefficients), exact surds for what's left if it is a
// quadratic, numbers otherwise. Checks: x³ − 6x² + 11x − 6 → 1, 2, 3; x² − 3x + 1 → (3 ± √5)/2; x³ − x − 1 → 1.324717957.
const def: ToolDef<string, string, Opt> = {
  id: "polynomial-root-finder",
  name: "Polynomial Root Finder",
  category: "Math",
  template: "text",
  keywords: [
    "polynomial root finder",
    "solve cubic",
    "quadratic formula",
    "find zeros",
    "factor polynomial",
    "polynomial roots calculator",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "All roots of a polynomial up to degree 30, such as x^3 - 6x^2 + 11x - 6 or 2x^2 = 3x + 2: exact fractions and square roots where they exist, complex roots too, and the factored form when every root is rational.",
  options: { defaults: {}, fields: [] },
  async run(text) {
    const src = String(text ?? "").trim();
    if (!src) throw new ToolError("Type a polynomial, like x^3 - 6x^2 + 11x - 6.");
    for (const m of src.matchAll(/\^\s*\(?\s*(\d+)/g)) if (+m[1]! > 30) throw new ToolError("Up to degree 30.");
    const m = mathjs();
    const node = parse(m, sides(src));
    const vars = unknowns(node);
    if (vars.length > 1) throw new ToolError(`That has more than one unknown (${vars.join(", ")}).`);
    const v = vars[0] ?? "x";
    const rz = run(() => m.rationalize(node, {}, true)) as unknown as { coefficients: number[]; denominator: unknown };
    if (rz.denominator) throw new ToolError(`That divides by ${v}, so it isn't a polynomial.`);
    const qs = rz.coefficients.map(toQ);
    while (qs.length && qs.at(-1)!.p === 0n) qs.pop();
    if (qs.length < 2)
      throw new ToolError(
        qs.length ? "There is no unknown left: that's just a number." : "Every value is a root: it is zero everywhere.",
      );
    if (qs.length > 31) throw new ToolError("Up to degree 30.");
    // Whole-number coefficients, no common factor.
    const L = qs.reduce((l, r) => (l / (gcd(l, r.q) || 1n)) * r.q, 1n);
    let c = qs.map((r) => (r.p * L) / r.q);
    const G = c.reduce((g, x) => gcd(g, abs(x)), 0n) || 1n;
    c = c.map((x) => x / G);
    const found: [p: bigint, q: bigint][] = [];
    while (c.length > 1 && c[0] === 0n) {
      found.push([0n, 1n]);
      c.shift();
    }
    const ps = c.length > 1 ? divisors(c[0]!) : [];
    const qd = c.length > 1 ? divisors(c.at(-1)!) : [];
    if (ps && qd && ps.length * qd.length <= 40_000)
      for (const q of qd)
        for (const p0 of ps)
          for (const p of [p0, -p0]) {
            if (gcd(abs(p), q) !== 1n) continue;
            let r: bigint[] | null;
            while (c.length > 1 && (r = divide(c, p, q))) {
              found.push([p, q]);
              c = r;
            }
          }
    const lines: string[] = [];
    const count = new Map<string, number>();
    for (const [p, q] of found) count.set(`${p}/${q}`, (count.get(`${p}/${q}`) ?? 0) + 1);
    const rational = [...count].map(([k, n]) => {
      const [p, q] = k.split("/").map(BigInt) as [bigint, bigint];
      return { p, q, n, x: Number(p) / Number(q) };
    });
    rational.sort((a, b) => a.x - b.x);
    for (const r of rational)
      lines.push(
        `${v} = ${fracText(Q(r.p, r.q)).replace("-", "−")}${r.q === 1n ? "" : ` ≈ ${fmt(r.x)}`}${r.n > 1 ? ` (${r.n === 2 ? "twice" : `${r.n} times`})` : ""}`,
      );
    const left = c.length - 1;
    if (left === 2) lines.push(...quadratic(c[0]!, c[1]!, c[2]!, v));
    else if (left >= 3) {
      const z = numericRoots(c.map(Number)).sort(
        (a, b) => Math.abs(a[1]) - Math.abs(b[1]) || a[0] - b[0] || a[1] - b[1],
      );
      for (const [re, im] of z) {
        if (im < 0) continue;
        lines.push(im === 0 ? `${v} ≈ ${fmt(re)}` : `${v} ≈ ${fmt(re)} ± ${fmt(im)}i`);
      }
    }
    if (left === 0 && rational.length) {
      // The original is (G/L)·c, and c is now k·Π(qx − p): what is left in c is k.
      const lead = Q(G * c[0]!, L);
      const factor = (r: { p: bigint; q: bigint }) =>
        r.p === 0n ? v : `(${r.q === 1n ? "" : r.q}${v} ${r.p > 0n ? "−" : "+"} ${abs(r.p)})`;
      const k = lead.p === lead.q ? "" : lead.p === -lead.q ? "−" : `${fracText(lead).replace("-", "−")}`;
      lines.push("", `Factored: ${k}${rational.map((r) => factor(r) + (r.n > 1 ? `^${r.n}` : "")).join("")}`);
    }
    return lines.join("\n");
  },
  examples: [
    {
      name: "cubic with whole roots",
      input: "x^3 - 6x^2 + 11x - 6",
      expect: "x = 1\nx = 2\nx = 3\n\nFactored: (x − 1)(x − 2)(x − 3)",
    },
    {
      name: "fraction root, equation form",
      input: "2x^2 = 3x + 2",
      expect: "x = −1/2 ≈ −0.5\nx = 2\n\nFactored: (2x + 1)(x − 2)",
    },
    { name: "surds", input: "x^2 - 3x + 1", expect: "x = (3 ± √5)/2 ≈ 2.618033989, 0.3819660113" },
    { name: "complex pair", input: "t^2 + t + 1", expect: "t = −1/2 ± (√3/2)i ≈ −0.5 ± 0.8660254038i" },
    {
      name: "edge: numeric cubic and a repeated root",
      input: "(x^3 - x - 1)(x - 2)^2",
      expect: (s) => s.startsWith("x = 2 (twice)\nx ≈ 1.324717957\nx ≈ −0.6623589786 ± 0.5622795121i"),
    },
    { name: "invalid: not a polynomial", input: "sin(x) = 0", error: "unsolved function" },
  ],
};
export default def;
