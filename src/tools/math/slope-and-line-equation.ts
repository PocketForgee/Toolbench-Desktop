import { ToolError } from "../../core/types";
import { qDec, qText, terms, toQ } from "../_lib/algebra";
import { calc, num, row } from "../_lib/calc";
import { gcd } from "../_lib/num";
import { div, mul, Q, sub, add } from "../_lib/rational";

type Opt = { x1: number; y1: number; x2: number; y2: number };

const f = (x: number) => String(+x.toPrecision(8)).replace("-", "−");
const lcm = (a: bigint, b: bigint) => (a / gcd(a, b)) * b;
/** "y − 2", "x + 3", "y" */
const shifted = (name: string, v: Q) =>
  v.p === 0n ? name : `${name} ${v.p < 0n ? "+" : "−"} ${qText(Q(v.p < 0n ? -v.p : v.p, v.q))}`;

// Exact fractions throughout (0.5 is 1/2, not 0.5000000001). Checks: (1, 2) and (4, 8) → y = 2x, 2x − y = 0;
// (2, 3) and (5, 1) → y = −(2/3)x + 13/3, 2x + 3y = 13.
const def = calc<Opt>({
  id: "slope-and-line-equation",
  name: "Slope & Line Equation",
  category: "Math",
  keywords: [
    "slope calculator",
    "equation of a line",
    "two point form",
    "y = mx + b",
    "slope intercept form",
    "standard form line",
  ],
  about:
    "The line through two points: slope, y = mx + b, point-slope and standard form, with intercepts, distance, midpoint, angle and the perpendicular slope, as exact fractions.",
  options: {
    defaults: { x1: 1, y1: 2, x2: 4, y2: 8 },
    fields: [
      { key: "x1", label: "x₁", type: "number", min: -1e9, max: 1e9 },
      { key: "y1", label: "y₁", type: "number", min: -1e9, max: 1e9 },
      { key: "x2", label: "x₂", type: "number", min: -1e9, max: 1e9 },
      { key: "y2", label: "y₂", type: "number", min: -1e9, max: 1e9 },
    ],
  },
  async run(_, o) {
    const [a, b, c, d] = [
      num(o.x1, "x₁", -1e9, 1e9),
      num(o.y1, "y₁", -1e9, 1e9),
      num(o.x2, "x₂", -1e9, 1e9),
      num(o.y2, "y₂", -1e9, 1e9),
    ];
    if (a === c && b === d) throw new ToolError("The two points are the same: a line needs two different points.");
    const [x1, y1, x2, y2] = [a, b, c, d].map(toQ) as [Q, Q, Q, Q];
    const rise = sub(y2, y1);
    const run = sub(x2, x1);
    // Standard form Ax + By = C with whole numbers, A ≥ 0.
    let [A, B] = [rise, sub(x1, x2)];
    let C = add(mul(A, x1), mul(B, y1));
    const L = lcm(lcm(A.q, B.q), C.q);
    let [ai, bi, ci] = [A, B, C].map((v) => (v.p * L) / v.q) as [bigint, bigint, bigint];
    const g = gcd(gcd(ai, bi), ci) || 1n;
    [ai, bi, ci] = [ai / g, bi / g, ci / g];
    if (ai < 0n || (ai === 0n && bi < 0n)) [ai, bi, ci] = [-ai, -bi, -ci];
    [A, B, C] = [Q(ai), Q(bi), Q(ci)];
    const standard = `${terms([A, B], ["x", "y"])} = ${qText(C)}`;
    const mid = `(${qText(div(add(x1, x2), Q(2n)))}, ${qText(div(add(y1, y2), Q(2n)))})`;
    const dist = f(Math.hypot(c - a, d - b));
    if (run.p === 0n)
      return {
        primary: { label: "line", value: `x = ${qText(x1)}` },
        rows: [
          ["Slope", "undefined (vertical line)"],
          ["Standard form", standard],
          ["x-intercept", qText(x1)],
          ["Distance between the points", dist],
          ["Midpoint", mid],
          ["Perpendicular slope", "0"],
        ],
      };
    const m = div(rise, run);
    const k = sub(y1, mul(m, x1));
    const deg = (Math.atan2(Number(m.p), Number(m.q)) * 180) / Math.PI;
    return {
      primary: { label: "line", value: `y = ${terms([m], ["x"], k)}` },
      rows: [
        ["Slope", qText(m) + qDec(m)],
        ["y-intercept", qText(k) + qDec(k)],
        [
          "x-intercept",
          m.p === 0n
            ? "none (horizontal line)"
            : (() => {
                const xi = div(Q(-k.p, k.q), m);
                return qText(xi) + qDec(xi);
              })(),
        ],
        ["Point-slope form", `${shifted("y", y1)} = ${qText(m)}(${shifted("x", x1)})`],
        ["Standard form", standard],
        ["Distance between the points", dist],
        ["Midpoint", mid],
        ["Angle with the x-axis", `${f(deg)}°`],
        [
          "Perpendicular slope",
          m.p === 0n
            ? "undefined (vertical)"
            : (() => {
                const p = div(Q(-1n), m);
                return qText(p) + qDec(p);
              })(),
        ],
      ],
    };
  },
  examples: [
    {
      name: "through the origin",
      input: null,
      expect: (o) =>
        o.primary.value === "y = 2x" &&
        row(o, "Standard form") === "2x − y = 0" &&
        row(o, "Distance between the points") === "6.7082039" &&
        row(o, "Midpoint") === "(5/2, 5)" &&
        row(o, "Angle with the x-axis") === "63.434949°",
    },
    {
      name: "fractional slope",
      input: null,
      opts: { x1: 2, y1: 3, x2: 5, y2: 1 },
      expect: (o) =>
        o.primary.value === "y = −(2/3)x + 13/3" &&
        row(o, "Standard form") === "2x + 3y = 13" &&
        row(o, "Perpendicular slope") === "3/2 ≈ 1.5" &&
        row(o, "Point-slope form") === "y − 3 = −2/3(x − 2)",
    },
    {
      name: "vertical",
      input: null,
      opts: { x1: 3, y1: 1, x2: 3, y2: 5 },
      expect: (o) => o.primary.value === "x = 3" && row(o, "Standard form") === "x = 3",
    },
    {
      name: "edge: horizontal with decimals",
      input: null,
      opts: { x1: 0, y1: 0.5, x2: 2, y2: 0.5 },
      expect: (o) =>
        o.primary.value === "y = 1/2" &&
        row(o, "Perpendicular slope") === "undefined (vertical)" &&
        row(o, "Standard form") === "2y = 1",
    },
    { name: "invalid: same point", input: null, opts: { x2: 1, y2: 2 }, error: "same" },
  ],
});
export default def;
