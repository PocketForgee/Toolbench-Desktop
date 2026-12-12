import { ToolError, type ToolDef } from "../../core/types";
import { parseFormula, splitCharge } from "../_lib/elements";
import { gcd } from "../_lib/num";
import { div, mul, Q, sub } from "../_lib/rational";

type Opt = Record<string, never>;

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
};
/** "Fe2(SO4)3" → "Fe₂(SO₄)₃", charge 2− → "²⁻". */
function pretty(sp: string) {
  const [f, z] = splitCharge(sp);
  if (f === "e") return "e⁻";
  const body = f.replace(/([A-Za-z)\]}])(\d+)/g, (_, a: string, d: string) => a + [...d].map((c) => SUB[+c]).join(""));
  return (
    body + (z ? [...`${Math.abs(z) === 1 ? "" : Math.abs(z)}${z < 0 ? "-" : "+"}`].map((c) => SUP[c]).join("") : "")
  );
}

/**
 * Coefficients that balance every element and the charge: the one-dimensional null space of the element-count
 * matrix (products negated), found exactly with fractions, then scaled to the smallest whole numbers.
 */
export function balance(eq: string) {
  const sides = eq.split(/\s*(?:<?=+>?|→|⇌|<?-+>)\s*/);
  if (sides.length !== 2 || !sides[0]!.trim() || !sides[1]!.trim())
    throw new ToolError('Write the equation with "=" or "->" between the two sides, like H2 + O2 = H2O.');
  const split = (s: string) =>
    s
      .split(/\s+\+\s+|\s*\+\s*(?=[A-Z([e])/)
      .map((x) => x.trim().replace(/^\d+(?=[A-Z([])/, ""))
      .filter(Boolean);
  const left = split(sides[0]!);
  const right = split(sides[1]!);
  const species = [...left, ...right];
  if (species.length > 20) throw new ToolError("Up to 20 substances.");
  const counts = species.map((s) => {
    const [f, z] = splitCharge(s);
    return { el: f === "e" ? new Map<string, number>() : parseFormula(f), z };
  });
  const els = [...new Set(counts.flatMap((c) => [...c.el.keys()]))];
  const rows = els.map((e) => counts.map((c, j) => (j < left.length ? 1 : -1) * (c.el.get(e) ?? 0)));
  if (counts.some((c) => c.z)) rows.push(counts.map((c, j) => (j < left.length ? 1 : -1) * c.z));
  // Reduced row echelon form over the rationals.
  const n = species.length;
  if (rows.some((r) => r.some((v) => !Number.isSafeInteger(v))))
    throw new ToolError("Those counts are too large to balance.");
  const m = rows.map((r) => r.map((v) => Q(BigInt(v))));
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < n && r < m.length; c++) {
    const p = m.findIndex((row, i) => i >= r && row[c]!.p !== 0n);
    if (p < 0) continue;
    [m[r], m[p]] = [m[p]!, m[r]!];
    const piv = m[r]![c]!;
    m[r] = m[r]!.map((v) => div(v, piv));
    for (let i = 0; i < m.length; i++)
      if (i !== r && m[i]![c]!.p !== 0n) {
        const k = m[i]![c]!;
        m[i] = m[i]!.map((v, j) => sub(v, mul(k, m[r]![j]!)));
      }
    pivots.push(c);
    r++;
  }
  const free = [...Array(n).keys()].filter((c) => !pivots.includes(c));
  if (free.length === 0) throw new ToolError("This can't be balanced: check the formulas, or a substance is missing.");
  if (free.length > 1)
    throw new ToolError(
      "This balances in more than one way: it is really two reactions. Split it up or check the formulas.",
    );
  const f = free[0]!;
  const x = [...Array(n)].map((_, c) => (c === f ? Q(1n) : Q(0n)));
  pivots.forEach((c, i) => (x[c] = Q(-m[i]![f]!.p, m[i]![f]!.q)));
  const lcm = x.reduce((a, v) => (a / (gcd(a, v.q) || 1n)) * v.q, 1n);
  let ints = x.map((v) => (v.p * lcm) / v.q);
  const g = ints.reduce((a, v) => gcd(a, v < 0n ? -v : v), 0n) || 1n;
  ints = ints.map((v) => v / g);
  if (ints.every((v) => v <= 0n)) ints = ints.map((v) => -v);
  if (ints.some((v) => v <= 0n))
    throw new ToolError("This can't be balanced as written: a substance would need to be on the other side.");
  const term = (s: string, k: bigint) => `${k === 1n ? "" : k}${pretty(s)}`;
  return {
    coefficients: ints.map(Number),
    text: `${left.map((s, i) => term(s, ints[i]!)).join(" + ")} → ${right.map((s, i) => term(s, ints[left.length + i]!)).join(" + ")}`,
    atoms: els.map(
      (e) =>
        [e, counts.reduce((a, c, j) => a + (j < left.length ? Number(ints[j]) * (c.el.get(e) ?? 0) : 0), 0)] as [
          string,
          number,
        ],
    ),
  };
}

// Checks: Fe + O2 = Fe2O3 → 4Fe + 3O₂ → 2Fe₂O₃; C3H8 + O2 = CO2 + H2O → 1, 5, 3, 4; with ions,
// MnO4- + Fe2+ + H+ = Mn2+ + Fe3+ + H2O → MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O.
const def: ToolDef<string, string, Opt> = {
  id: "chemical-equation-balancer",
  name: "Chemical Equation Balancer",
  category: "Student",
  template: "text",
  keywords: [
    "balance chemical equation",
    "equation balancer",
    "chemistry balancer",
    "stoichiometry",
    "balance redox",
    "chemical reaction",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Balance chemical equations, one per line, including ionic and redox ones: H2 + O2 = H2O, or MnO4- + Fe2+ + H+ = Mn2+ + Fe3+ + H2O. Write charges with ^ when unclear (SO4^2-).",
  options: { defaults: {}, fields: [] },
  async run(text) {
    return text
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => {
        const b = balance(l);
        return `${b.text}\n  atoms each side: ${b.atoms.map(([e, n]) => `${e} ${n}`).join(", ")}`;
      })
      .join("\n");
  },
  examples: [
    { name: "rusting iron", input: "Fe + O2 = Fe2O3", expect: "4Fe + 3O₂ → 2Fe₂O₃\n  atoms each side: Fe 4, O 6" },
    {
      name: "burning propane",
      input: "C3H8 + O2 -> CO2 + H2O",
      expect: (s) => s.startsWith("C₃H₈ + 5O₂ → 3CO₂ + 4H₂O"),
    },
    {
      name: "redox with ions",
      input: "MnO4- + Fe2+ + H+ = Mn2+ + Fe3+ + H2O",
      expect: (s) => s.startsWith("MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O"),
    },
    {
      name: "edge: hydrate and brackets",
      input: "CuSO4·5H2O = CuSO4 + H2O",
      expect: (s) => s.startsWith("CuSO₄·5H₂O → CuSO₄ + 5H₂O"),
    },
    { name: "invalid: impossible", input: "H2 = O2", error: "can't be balanced" },
    { name: "invalid: no equals sign", input: "H2 + O2", error: "between the two sides" },
  ],
};
export default def;
