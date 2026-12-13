// Cubic Bezier Editor: CSS timing curves. Points are (x1, y1, x2, y2) with x in [0, 1]; y may overshoot.

export type Curve = [number, number, number, number];

export const PRESETS: [string, Curve][] = [
  ["ease", [0.25, 0.1, 0.25, 1]],
  ["linear", [0, 0, 1, 1]],
  ["ease-in", [0.42, 0, 1, 1]],
  ["ease-out", [0, 0, 0.58, 1]],
  ["ease-in-out", [0.42, 0, 0.58, 1]],
  ["ease-in-back", [0.36, 0, 0.66, -0.56]],
  ["ease-out-back", [0.34, 1.56, 0.64, 1]],
  ["ease-out-expo", [0.16, 1, 0.3, 1]],
];

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const bez = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;

/** The curve's progress (y) at time x, by bisection on x(t). */
export function ease(c: Curve, x: number) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (bez(m, c[0], c[2]) < x) lo = m;
    else hi = m;
  }
  return bez((lo + hi) / 2, c[1], c[3]);
}

/** Clamps x to [0, 1] and y to [-1, 2], rounded to 3 places, as CSS needs. */
export const clampCurve = (c: Curve): Curve => [
  r3(Math.min(1, Math.max(0, c[0]))),
  r3(Math.min(2, Math.max(-1, c[1]))),
  r3(Math.min(1, Math.max(0, c[2]))),
  r3(Math.min(2, Math.max(-1, c[3]))),
];

export const toCss = (c: Curve) => {
  const named = PRESETS.slice(0, 5).find(([, p]) => p.every((v, i) => v === c[i]));
  return named ? named[0] : `cubic-bezier(${c.join(", ")})`;
};

/** Reads "cubic-bezier(.17,.67,.83,.67)", four bare numbers, or a CSS keyword. */
export function parseCurve(s: string): Curve | null {
  const t = s.trim().toLowerCase().replace(/;$/, "");
  const named = PRESETS.find(([n]) => n === t);
  if (named) return named[1];
  const m = /^(?:cubic-bezier\()?\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)?$/.exec(t);
  if (!m) return null;
  const c = [m[1], m[2], m[3], m[4]].map(Number) as Curve;
  if (c.some((v) => !Number.isFinite(v)) || c[0] < 0 || c[0] > 1 || c[2] < 0 || c[2] > 1) return null;
  return c;
}
