import { ToolError } from "../../core/types";
import { parse, unknowns } from "../_lib/algebra";
import { calc } from "../_lib/calc";
import { mathjs, run } from "../_lib/mathx";

type Opt = { f: string; v: string; a: string; b: string };

// Gauss–Kronrod 7/15 nodes and weights (QUADPACK qk15).
const XK = [
  0.991455371120813, 0.949107912342759, 0.864864423359769, 0.741531185599394, 0.586087235467691, 0.405845151377397,
  0.207784955007898, 0,
];
const WK = [
  0.022935322010529, 0.063092092629979, 0.10479001032225, 0.140653259715525, 0.169004726639267, 0.190350578064785,
  0.204432940075298, 0.209482141084728,
];
const WG = [0.12948496616887, 0.279705391489277, 0.381830050505119, 0.417959183673469];

/** Adaptive Gauss–Kronrod on [a, b]: split the worst piece until the error estimate is tiny or the budget runs out. */
export function integrate(g: (x: number) => number, a: number, b: number) {
  const piece = (lo: number, hi: number) => {
    const c = (lo + hi) / 2;
    const h = (hi - lo) / 2;
    let k = WK[7]! * g(c);
    let gs = WG[3]! * g(c);
    for (let i = 0; i < 7; i++) {
      const s = g(c - h * XK[i]!) + g(c + h * XK[i]!);
      k += WK[i]! * s;
      if (i % 2 === 1) gs += WG[(i - 1) / 2]! * s;
    }
    return { lo, hi, v: k * h, e: Math.abs((k - gs) * h) };
  };
  const list = [piece(a, b)];
  for (let n = 0; n < 2000; n++) {
    const total = list.reduce((s, p) => s + p.e, 0);
    const value = list.reduce((s, p) => s + p.v, 0);
    if (total <= Math.max(1e-12, 1e-11 * Math.abs(value))) break;
    list.sort((p, q) => q.e - p.e);
    const w = list.shift()!;
    const mid = (w.lo + w.hi) / 2;
    list.push(piece(w.lo, mid), piece(mid, w.hi));
  }
  return { value: list.reduce((s, p) => s + p.v, 0), error: list.reduce((s, p) => s + p.e, 0) };
}

const f10 = (x: number) => String(+x.toPrecision(10)).replace("-", "−");
const bound = (s: string, which: string) => {
  const t = s.trim().toLowerCase().replace(/π/g, "pi").replace(/∞/g, "inf").replace(/−/g, "-");
  if (/^[+]?(inf|infinity)$/.test(t)) return Infinity;
  if (/^-(inf|infinity)$/.test(t)) return -Infinity;
  const v = run(() => mathjs().evaluate(t)) as unknown;
  if (typeof v !== "number" || !Number.isFinite(v))
    throw new ToolError(`The ${which} limit must be a number, pi/2, or inf.`);
  return v;
};

// Infinite limits map to a finite interval: x = t/(1 − t²) for (−∞, ∞), x = a + t/(1 − t) for [a, ∞).
// Checks: ∫₀^π sin x dx = 2; ∫₀¹ x² dx = 1/3; ∫ e^(−x²) over all x = √π = 1.772453851.
const def = calc<Opt>({
  id: "definite-integral-calculator",
  name: "Definite Integral Calculator",
  category: "Math",
  keywords: [
    "definite integral calculator",
    "integrate",
    "area under curve",
    "numerical integration",
    "integral calculator",
    "improper integral",
  ],
  about:
    "The value of a definite integral, the signed area under a curve between two limits, including infinite limits, by adaptive Gauss–Kronrod quadrature with an error estimate.",
  options: {
    defaults: { f: "sin(x)", v: "x", a: "0", b: "pi" },
    fields: [
      { key: "f", label: "f(x)", type: "text", placeholder: "x^2 * e^-x" },
      { key: "v", label: "Variable", type: "text" },
      { key: "a", label: "From (a number, pi/2, -inf)", type: "text" },
      { key: "b", label: "To", type: "text" },
    ],
  },
  async run(_, o) {
    const m = mathjs();
    const src = String(o.f ?? "").trim();
    if (!src) throw new ToolError("Type a function, like x^2.");
    if (src.length > 300) throw new ToolError("That function is too long.");
    const v = String(o.v ?? "").trim() || "x";
    if (!/^[A-Za-z]\w{0,9}$/.test(v)) throw new ToolError("The variable must be a name like x or t.");
    const node = parse(m, src);
    const others = unknowns(node).filter((n) => n !== v);
    if (others.length) throw new ToolError(`Give numbers for ${others.join(", ")}: only ${v} can vary.`);
    const code = run(() => node.compile());
    const fx = (x: number) => {
      const y = code.evaluate({ [v]: x }) as unknown;
      if (typeof y !== "number")
        throw new ToolError("The function must give a real number (no complex values) across the range.");
      if (!Number.isFinite(y))
        throw new ToolError(
          `The function is infinite or undefined at ${v} = ${f10(x)}, so the integral may not exist.`,
        );
      return y;
    };
    let a = bound(String(o.a ?? ""), "lower");
    let b = bound(String(o.b ?? ""), "upper");
    const sign = a > b ? -1 : 1;
    if (a > b) [a, b] = [b, a];
    if (a === b) return { primary: { label: "integral", value: "0" } };
    let g: (t: number) => number;
    let lo = a;
    let hi = b;
    if (a === -Infinity && b === Infinity) {
      g = (t) => fx(t / (1 - t * t)) * ((1 + t * t) / (1 - t * t) ** 2);
      [lo, hi] = [-1, 1];
    } else if (b === Infinity) {
      g = (t) => fx(a + t / (1 - t)) / (1 - t) ** 2;
      [lo, hi] = [0, 1];
    } else if (a === -Infinity) {
      g = (t) => fx(b - (1 - t) / t) / (t * t);
      [lo, hi] = [0, 1];
    } else g = fx;
    const r = integrate((t) => g(t), lo, hi);
    const value = sign * r.value;
    const close = Math.abs(value - Math.round(value)) < 1e-9 ? String(Math.round(value)).replace("-", "−") : f10(value);
    return {
      primary: { label: "integral", value: close },
      rows: [
        ["More digits", String(value).replace("-", "−")],
        ["Error estimate", `± ${r.error.toExponential(1)}`],
      ],
      note:
        r.error > 1e-6 * Math.max(1, Math.abs(value))
          ? "The error estimate is large: the function may swing wildly, or the integral may not converge."
          : undefined,
    };
  },
  examples: [
    { name: "sine over half a turn", input: null, expect: (o) => o.primary.value === "2" },
    {
      name: "x squared",
      input: null,
      opts: { f: "x^2", a: "0", b: "1" },
      expect: (o) => o.primary.value === "0.3333333333",
    },
    {
      name: "Gaussian over everything",
      input: null,
      opts: { f: "e^(-x^2)", a: "-inf", b: "inf" },
      expect: (o) => o.primary.value === "1.772453851",
    },
    {
      name: "edge: reversed limits flip the sign",
      input: null,
      opts: { f: "1/x^2", a: "inf", b: "1" },
      expect: (o) => o.primary.value === "−1",
    },
    {
      name: "invalid: blows up",
      input: null,
      opts: { f: "1/(x-0.5)", a: "0", b: "1" },
      error: "infinite or undefined",
    },
  ],
});
export default def;
