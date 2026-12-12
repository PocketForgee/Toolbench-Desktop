// Exact fractions with BigInt: p/q in lowest terms, q > 0.
import { ToolError } from "../../core/types";
import { babs, gcd } from "./num";

export type Q = { p: bigint; q: bigint };
export function Q(p: bigint, q = 1n): Q {
  if (q === 0n) throw new ToolError("Division by zero.");
  if (q < 0n) [p, q] = [-p, -q];
  const g = gcd(p, q) || 1n;
  return { p: p / g, q: q / g };
}
const LIMIT = 4000; // digits: keeps a long expression from growing without end
const chk = (r: Q) => {
  if (r.p.toString().length + r.q.toString().length > LIMIT) throw new ToolError("The numbers grew too large.");
  return r;
};
export const add = (a: Q, b: Q) => chk(Q(a.p * b.q + b.p * a.q, a.q * b.q));
export const sub = (a: Q, b: Q) => chk(Q(a.p * b.q - b.p * a.q, a.q * b.q));
export const mul = (a: Q, b: Q) => chk(Q(a.p * b.p, a.q * b.q));
export const div = (a: Q, b: Q) => chk(Q(a.p * b.q, a.q * b.p));

/** "0.375" → 3/8, "0.1(6)" → 1/6 (digits in brackets repeat), "-2.5" → −5/2. */
export function fromDecimal(s: string): Q {
  const m = /^(-?)(\d*)(?:\.(\d*)(?:\((\d+)\))?)?$/.exec(s.trim());
  if (!m || (!m[2] && !m[3] && !m[4])) throw new ToolError(`"${s.slice(0, 20)}" isn't a decimal.`);
  if ((m[2] ?? "").length + (m[3] ?? "").length + (m[4] ?? "").length > 300)
    throw new ToolError("Enter up to 300 digits.");
  const sign = m[1] ? -1n : 1n;
  const int = BigInt(m[2] || "0");
  const fix = m[3] ?? "";
  const rep = m[4] ?? "";
  const tf = 10n ** BigInt(fix.length);
  let r = Q(int * tf + BigInt(fix || "0"), tf);
  if (rep) r = add(r, Q(BigInt(rep), (10n ** BigInt(rep.length) - 1n) * tf));
  return Q(sign * r.p, r.q);
}

/** Expression of fractions, mixed numbers (1 1/2), decimals, + − × ÷ * / and brackets. */
export function evaluate(src: string): Q {
  const s = src
    .replace(/[−–]/g, "-")
    .replace(/[×x*]/g, "*")
    .replace(/÷/g, "/")
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "($1+$2/$3)");
  let i = 0;
  const ws = () => {
    while (s[i] === " " || s[i] === "\t" || s[i] === "\n") i++;
  };
  const atom = (): Q => {
    ws();
    if (s[i] === "(") {
      i++;
      const v = expr();
      ws();
      if (s[i] !== ")") throw new ToolError("A bracket isn't closed.");
      i++;
      return v;
    }
    if (s[i] === "-") {
      i++;
      const v = atom();
      return Q(-v.p, v.q);
    }
    const m = /^\d*\.?\d+(?:\(\d+\))?|^\d+\./.exec(s.slice(i));
    if (!m) throw new ToolError(i >= s.length ? "The expression ends too soon." : `Unexpected "${s[i]}".`);
    i += m[0].length;
    return fromDecimal(m[0]);
  };
  const term = (): Q => {
    let v = atom();
    for (;;) {
      ws();
      const op = s[i];
      if (op !== "*" && op !== "/") return v;
      i++;
      const r = atom();
      v = op === "*" ? mul(v, r) : div(v, r);
    }
  };
  const expr = (): Q => {
    let v = term();
    for (;;) {
      ws();
      const op = s[i];
      if (op !== "+" && op !== "-") return v;
      i++;
      const r = term();
      v = op === "+" ? add(v, r) : sub(v, r);
    }
  };
  if (!s.trim()) throw new ToolError("Enter fractions, like 1/2 + 3/4.");
  if (s.length > 2000) throw new ToolError("Enter up to 2,000 characters.");
  const v = expr();
  ws();
  if (i < s.length) throw new ToolError(`Unexpected "${s[i]}".`);
  return v;
}

export const fracText = (r: Q) => (r.q === 1n ? String(r.p) : `${r.p}/${r.q}`);
export function mixed(r: Q) {
  if (r.q === 1n || babs(r.p) < r.q) return fracText(r);
  const w = r.p / r.q;
  const rest = babs(r.p % r.q);
  return `${w} ${rest}/${r.q}`;
}
/** Decimal with up to `digits` places, and whether it stopped early. Exact long division. */
export function toDecimal(r: Q, digits = 15) {
  const neg = r.p < 0n;
  let n = babs(r.p);
  const int = n / r.q;
  n %= r.q;
  let out = "";
  for (let k = 0; k < digits && n; k++) {
    n *= 10n;
    out += String(n / r.q);
    n %= r.q;
  }
  return `${neg ? "-" : ""}${int}${out ? "." + out : ""}${n ? "…" : ""}`;
}
