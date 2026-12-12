// Equations for the algebra tools: read "lhs = rhs" with mathjs, find linear coefficients, solve exactly over the
// rationals (Gauss–Jordan with BigInt fractions), and print fractions and terms nicely.
import type { MathJsInstance, MathNode } from "mathjs";
import { ToolError } from "../../core/types";
import { approx } from "../math/decimal-to-fraction";
import { div, fracText, fromDecimal, mul, Q, sub } from "./rational";
import { run } from "./mathx";

const CONSTANTS = new Set(["pi", "PI", "e", "E", "i", "tau", "phi", "Infinity", "NaN", "true", "false", "null"]);

/** "3x + 2 = 7 - y" → the expression lhs − rhs. No "=" means "= 0". */
export function sides(eq: string): string {
  const s = String(eq ?? "").trim();
  if (!s) throw new ToolError("Type an equation.");
  if (s.length > 500) throw new ToolError("That equation is too long.");
  const parts = s.split(/(?<![<>=!])=(?!=)/);
  if (parts.length > 2) throw new ToolError(`Use one "=" per equation ("${s.slice(0, 30)}").`);
  if (parts.length === 2 && (!parts[0]!.trim() || !parts[1]!.trim()))
    throw new ToolError(`Something is missing on one side of "=" ("${s.slice(0, 30)}").`);
  return parts.length === 2 ? `(${parts[0]}) - (${parts[1]})` : `(${parts[0]})`;
}

/** mathjs reads "2x" as 2·x already; this also turns "²" and "³" into powers. */
export const tidy = (s: string) =>
  s.replace(/²/g, "^2").replace(/³/g, "^3").replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/");

export function parse(m: MathJsInstance, src: string): MathNode {
  return run(() => m.parse(tidy(src)));
}

/** Names used as unknowns: every symbol that isn't a function being called or a known constant. */
export function unknowns(node: MathNode): string[] {
  const out = new Set<string>();
  node.traverse((n, _path, parent) => {
    if (n.type !== "SymbolNode") return;
    const name = (n as unknown as { name: string }).name;
    if (parent && parent.type === "FunctionNode" && (parent as unknown as { fn: MathNode }).fn === n) return;
    if (!CONSTANTS.has(name)) out.add(name);
  });
  return [...out].sort((a, b) => a.length - b.length || a.localeCompare(b));
}

/** A float as an exact fraction when it is one (0.1 → 1/10, 1/3 → 1/3), else its 12-place decimal. */
export function toQ(x: number): Q {
  if (!Number.isFinite(x) || Math.abs(x) > 1e15) throw new ToolError("A coefficient is too large or not a number.");
  const exact = fromDecimal(x.toFixed(12));
  const near = approx(exact, 1_000_000n);
  return Math.abs(Number(near.p) / Number(near.q) - x) <= 1e-10 * Math.max(1, Math.abs(x)) ? near : exact;
}

/** Coefficients c0 + Σ ci·vi of an expression that must be linear in vars; checked at two extra points. */
export function linear(expr: MathNode, vars: string[], label: string): Q[] {
  const f = run(() => expr.compile());
  const at = (vals: number[]) => {
    const v = run(() => f.evaluate(Object.fromEntries(vars.map((k, i) => [k, vals[i]!])))) as unknown;
    if (typeof v !== "number" || !Number.isFinite(v)) throw new ToolError(`${label} doesn't give a plain number.`);
    return v;
  };
  const c0 = at(vars.map(() => 0));
  const cs = vars.map((_, i) => at(vars.map((__, j) => (i === j ? 1 : 0))) - c0);
  for (const k of [1, 2]) {
    const p = vars.map((_, i) => 0.37 * k + 1.91 * i * k - 2.3);
    const want = c0 + cs.reduce((a, c, i) => a + c * p[i]!, 0);
    const got = at(p);
    if (Math.abs(got - want) > 1e-7 * Math.max(1, Math.abs(got), Math.abs(want)))
      throw new ToolError(`${label} isn't linear: it has a power, product or function of the unknowns.`);
  }
  return [toQ(c0), ...cs.map(toQ)];
}

export type Solution =
  { kind: "unique"; x: Q[] } | { kind: "none" } | { kind: "many"; pivots: number[]; free: number[]; rref: Q[][] };

/** Gauss–Jordan on the augmented matrix [A | b], exactly. */
export function solve(A: Q[][], b: Q[]): Solution {
  const n = A[0]?.length ?? 0;
  const M = A.map((r, i) => [...r, b[i]!]);
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < n && r < M.length; c++) {
    const p = M.findIndex((row, i) => i >= r && row[c]!.p !== 0n);
    if (p < 0) continue;
    [M[r], M[p]] = [M[p]!, M[r]!];
    const piv = M[r]![c]!;
    M[r] = M[r]!.map((v) => div(v, piv));
    for (let i = 0; i < M.length; i++)
      if (i !== r && M[i]![c]!.p !== 0n) {
        const k = M[i]![c]!;
        M[i] = M[i]!.map((v, j) => sub(v, mul(k, M[r]![j]!)));
      }
    pivots.push(c);
    r++;
  }
  if (M.some((row) => row.slice(0, n).every((v) => v.p === 0n) && row[n]!.p !== 0n)) return { kind: "none" };
  if (pivots.length < n)
    return { kind: "many", pivots, free: [...Array(n).keys()].filter((c) => !pivots.includes(c)), rref: M };
  const x = Array.from({ length: n }, () => Q(0n));
  pivots.forEach((c, i) => (x[c] = M[i]![n]!));
  return { kind: "unique", x };
}

/** 3/4 → "3/4", −5 → "−5", with a decimal when it isn't whole. */
export const qText = (r: Q) => fracText(r).replace("-", "−");
export const qDec = (r: Q) => {
  const v = Number(r.p) / Number(r.q);
  return r.q === 1n ? "" : ` ≈ ${String(+v.toPrecision(10)).replace("-", "−")}`;
};

/** "3x − y + 2": a linear combination with fractions, zero terms left out. */
export function terms(cs: Q[], names: string[], constant: Q = Q(0n)): string {
  const parts: string[] = [];
  cs.forEach((c, i) => {
    if (c.p === 0n) return;
    const a = c.p < 0n ? Q(-c.p, c.q) : c;
    const coef = a.p === 1n && a.q === 1n ? "" : a.q === 1n ? `${a.p}` : `(${fracText(a)})`;
    parts.push(`${parts.length ? (c.p < 0n ? " − " : " + ") : c.p < 0n ? "−" : ""}${coef}${names[i]}`);
  });
  if (constant.p !== 0n || !parts.length) {
    const a = constant.p < 0n ? Q(-constant.p, constant.q) : constant;
    parts.push(`${parts.length ? (constant.p < 0n ? " − " : " + ") : constant.p < 0n ? "−" : ""}${fracText(a)}`);
  }
  return parts.join("");
}
