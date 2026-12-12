import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { a: number; b: number; c: number; A: number; B: number; C: number };

const RAD = Math.PI / 180;
const f = (x: number) => String(+x.toPrecision(8)).replace("-", "−");
const cosRule = (s: number[], i: number) => {
  const [j, k] = [(i + 1) % 3, (i + 2) % 3];
  return Math.acos(Math.max(-1, Math.min(1, (s[j]! ** 2 + s[k]! ** 2 - s[i]! ** 2) / (2 * s[j]! * s[k]!)))) / RAD;
};

/** Every triangle with these sides a, b, c and opposite angles A, B, C (0 = unknown), in degrees. Two for the
 * ambiguous SSA case. */
export function solveTriangle(s0: number[], g0: number[]): { s: number[]; g: number[] }[] {
  const s = [...s0];
  const g = [...g0];
  const ks = s.filter(Boolean).length;
  const kg = g.filter(Boolean).length;
  if (ks + kg !== 3) throw new ToolError(`Give exactly three values and leave the others at 0 (you gave ${ks + kg}).`);
  if (!ks) throw new ToolError("Give at least one side: three angles fix the shape but not the size.");
  if (kg === 2) {
    const i = g.findIndex((x) => !x);
    g[i] = 180 - g.reduce((a, x) => a + x, 0);
    if (g[i]! <= 1e-9) throw new ToolError("The two angles add up to 180° or more.");
    const k = s.findIndex(Boolean);
    const ratio = s[k]! / Math.sin(g[k]! * RAD);
    return [{ s: g.map((x) => ratio * Math.sin(x * RAD)), g }];
  }
  if (ks === 3) {
    const [x, y, z] = [...s].sort((p, q) => p - q);
    if (x! + y! <= z! * (1 + 1e-12))
      throw new ToolError(
        "Those sides can't form a triangle: the two shorter ones must add up to more than the longest.",
      );
    return [{ s, g: [0, 1, 2].map((i) => cosRule(s, i)) }];
  }
  const i = g.findIndex(Boolean);
  if (!s[i]) {
    const [j, k] = [(i + 1) % 3, (i + 2) % 3];
    s[i] = Math.sqrt(s[j]! ** 2 + s[k]! ** 2 - 2 * s[j]! * s[k]! * Math.cos(g[i]! * RAD));
    return [{ s, g: [0, 1, 2].map((n) => (n === i ? g[i]! : cosRule(s, n))) }];
  }
  // Side-side-angle: the known angle is not between the known sides.
  const j = [0, 1, 2].find((n) => n !== i && s[n])!;
  const k = 3 - i - j;
  const sinJ = (s[j]! * Math.sin(g[i]! * RAD)) / s[i]!;
  if (sinJ > 1 + 1e-12)
    throw new ToolError("No triangle fits: the side opposite the given angle is too short to reach.");
  const b1 = Math.asin(Math.min(1, sinJ)) / RAD;
  const out = [b1, 180 - b1]
    .filter((b, n) => g[i]! + b < 180 - 1e-9 && (n === 0 || Math.abs(b - b1) > 1e-9))
    .map((b) => {
      const gs = [...g];
      const ss = [...s];
      gs[j] = b;
      gs[k] = 180 - g[i]! - b;
      ss[k] = (s[i]! * Math.sin(gs[k]! * RAD)) / Math.sin(g[i]! * RAD);
      return { s: ss, g: gs };
    });
  if (!out.length) throw new ToolError("No triangle fits those values.");
  return out;
}

const kind = (s: number[], g: number[]) => {
  const eq = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(x, y);
  const bySide =
    eq(s[0]!, s[1]!) && eq(s[1]!, s[2]!)
      ? "equilateral"
      : eq(s[0]!, s[1]!) || eq(s[1]!, s[2]!) || eq(s[0]!, s[2]!)
        ? "isosceles"
        : "scalene";
  const big = Math.max(...g);
  return `${Math.abs(big - 90) < 1e-7 ? "right" : big > 90 ? "obtuse" : "acute"}, ${bySide}`;
};

// Law of cosines for SSS and SAS, law of sines for ASA, AAS and SSA. Checks: 3, 4, 5 → area 6, A 36.869898°, C 90°;
// a 6, b 8, A 30° → two triangles, B 41.810315° or 138.18969°.
const def = calc<Opt>({
  id: "triangle-solver",
  name: "Triangle Solver",
  category: "Math",
  keywords: ["triangle solver", "law of sines", "law of cosines", "solve triangle", "missing side", "missing angle"],
  about:
    "Give any three of a triangle's sides and angles (at least one side) and get the rest: every side and angle, the area, perimeter and kind of triangle. Finds both triangles in the ambiguous case.",
  options: {
    defaults: { a: 3, b: 4, c: 5, A: 0, B: 0, C: 0 },
    fields: [
      { key: "a", label: "Side a", type: "number", min: 0, max: 1e12 },
      { key: "b", label: "Side b", type: "number", min: 0, max: 1e12 },
      { key: "c", label: "Side c", type: "number", min: 0, max: 1e12 },
      { key: "A", label: "Angle A (opposite a)", type: "number", min: 0, max: 180, unit: "°" },
      { key: "B", label: "Angle B (opposite b)", type: "number", min: 0, max: 180, unit: "°" },
      { key: "C", label: "Angle C (opposite c)", type: "number", min: 0, max: 180, unit: "°" },
    ],
  },
  async run(_, o) {
    const s = (["a", "b", "c"] as const).map((k) => num(o[k], `Side ${k}`, 0, 1e12));
    const g = (["A", "B", "C"] as const).map((k) => num(o[k], `Angle ${k}`, 0, 180));
    if (g.some((x) => x >= 180)) throw new ToolError("An angle must be under 180°.");
    const all = solveTriangle(s, g);
    const area = (t: { s: number[]; g: number[] }) => 0.5 * t.s[1]! * t.s[2]! * Math.sin(t.g[0]! * RAD);
    const lines = (t: { s: number[]; g: number[] }): [string, string][] => [
      ["a", f(t.s[0]!)],
      ["b", f(t.s[1]!)],
      ["c", f(t.s[2]!)],
      ["A", `${f(t.g[0]!)}°`],
      ["B", `${f(t.g[1]!)}°`],
      ["C", `${f(t.g[2]!)}°`],
      ["Perimeter", f(t.s[0]! + t.s[1]! + t.s[2]!)],
      ["Type", kind(t.s, t.g)],
    ];
    const t = all[0]!;
    if (!t.s.every((x) => Number.isFinite(x) && x > 0)) throw new ToolError("No triangle fits those values.");
    return {
      primary: { label: "area", value: f(area(t)) },
      rows: lines(t),
      table:
        all.length > 1
          ? {
              caption: "Both possible triangles",
              head: ["", "Triangle 1", "Triangle 2"],
              rows: [...lines(all[0]!), ["Area", f(area(all[0]!))]].map(
                ([l, v], n) => [l, v, n < 8 ? lines(all[1]!)[n]![1] : f(area(all[1]!))] as string[],
              ),
            }
          : undefined,
      note:
        all.length > 1 ? "Two triangles fit these values (the ambiguous case); the first is shown above." : undefined,
    };
  },
  examples: [
    {
      name: "3 4 5",
      input: null,
      expect: (o) =>
        o.primary.value === "6" &&
        row(o, "A") === "36.869898°" &&
        row(o, "C") === "90°" &&
        row(o, "Type") === "right, scalene",
    },
    {
      name: "two sides and the angle between",
      input: null,
      opts: { a: 5, b: 7, c: 0, C: 60 },
      expect: (o) => row(o, "c") === "6.244998" && o.primary.value === "15.155445" && row(o, "A") === "43.897886°",
    },
    {
      name: "two angles and a side",
      input: null,
      opts: { a: 0, b: 0, c: 10, A: 30, B: 60 },
      expect: (o) => row(o, "a") === "5" && row(o, "b") === "8.660254" && row(o, "C") === "90°",
    },
    {
      name: "edge: ambiguous case",
      input: null,
      opts: { a: 6, b: 8, c: 0, A: 30 },
      expect: (o) =>
        o.primary.value === "22.800678" &&
        o.table!.rows[4]![2] === "138.18969°" &&
        o.table!.rows[8]![2] === "4.9121346",
    },
    { name: "invalid: sides too short", input: null, opts: { a: 1, b: 2, c: 5 }, error: "can't form" },
    { name: "invalid: four values", input: null, opts: { A: 30 }, error: "exactly three" },
  ],
});
export default def;
