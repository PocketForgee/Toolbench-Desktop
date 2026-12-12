import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = {
  shape: string;
  side: number;
  w: number;
  l: number;
  s1: number;
  s2: number;
  s3: number;
  r: number;
  rx: number;
  ry: number;
  base: number;
  slant: number;
  h: number;
  b1: number;
  b2: number;
  d1: number;
  d2: number;
  n: number;
  outer: number;
  inner: number;
};

const f = (x: number) => String(+x.toPrecision(8));
const is =
  (...ks: string[]) =>
  (o: Record<string, unknown>) =>
    ks.includes(o.shape as string);

// Ellipse perimeter by Ramanujan's second formula (error under 0.04% even when long and thin). Checks: 8 × 5 rectangle
// → 40, 26; regular hexagon of side 2 → 10.392305; ellipse 5 × 3 → 47.12389, about 25.526999.
const def = calc<Opt>({
  id: "2d-shape-area-and-perimeter",
  name: "2D Shape Area & Perimeter",
  category: "Math",
  keywords: [
    "area calculator",
    "perimeter calculator",
    "area of shapes",
    "trapezoid area",
    "regular polygon area",
    "ellipse perimeter",
  ],
  about:
    "Area and perimeter of squares, rectangles, triangles, circles, ellipses, parallelograms, trapezoids, rhombuses, regular polygons and rings, with diagonals and other useful lengths.",
  options: {
    defaults: {
      shape: "rect",
      side: 4,
      w: 8,
      l: 5,
      s1: 3,
      s2: 4,
      s3: 5,
      r: 5,
      rx: 5,
      ry: 3,
      base: 8,
      slant: 5,
      h: 4,
      b1: 6,
      b2: 4,
      d1: 6,
      d2: 8,
      n: 6,
      outer: 5,
      inner: 3,
    },
    fields: [
      {
        key: "shape",
        label: "Shape",
        type: "select",
        choices: [
          ["square", "Square"],
          ["rect", "Rectangle"],
          ["tri", "Triangle (three sides)"],
          ["circle", "Circle"],
          ["ellipse", "Ellipse"],
          ["para", "Parallelogram"],
          ["trap", "Trapezoid (isosceles)"],
          ["rhombus", "Rhombus"],
          ["poly", "Regular polygon"],
          ["ring", "Ring (annulus)"],
        ],
      },
      { key: "side", label: "Side", type: "number", min: 0, max: 1e12, when: is("square", "poly") },
      { key: "n", label: "Number of sides", type: "number", min: 3, max: 1000, step: 1, when: is("poly") },
      { key: "w", label: "Width", type: "number", min: 0, max: 1e12, when: is("rect") },
      { key: "l", label: "Length", type: "number", min: 0, max: 1e12, when: is("rect") },
      { key: "s1", label: "Side 1", type: "number", min: 0, max: 1e12, when: is("tri") },
      { key: "s2", label: "Side 2", type: "number", min: 0, max: 1e12, when: is("tri") },
      { key: "s3", label: "Side 3", type: "number", min: 0, max: 1e12, when: is("tri") },
      { key: "r", label: "Radius", type: "number", min: 0, max: 1e12, when: is("circle") },
      { key: "rx", label: "Semi-axis a (half the width)", type: "number", min: 0, max: 1e12, when: is("ellipse") },
      { key: "ry", label: "Semi-axis b (half the height)", type: "number", min: 0, max: 1e12, when: is("ellipse") },
      { key: "base", label: "Base", type: "number", min: 0, max: 1e12, when: is("para") },
      { key: "slant", label: "Slanted side", type: "number", min: 0, max: 1e12, when: is("para") },
      { key: "b1", label: "Parallel side 1", type: "number", min: 0, max: 1e12, when: is("trap") },
      { key: "b2", label: "Parallel side 2", type: "number", min: 0, max: 1e12, when: is("trap") },
      { key: "h", label: "Height", type: "number", min: 0, max: 1e12, when: is("para", "trap") },
      { key: "d1", label: "Diagonal 1", type: "number", min: 0, max: 1e12, when: is("rhombus") },
      { key: "d2", label: "Diagonal 2", type: "number", min: 0, max: 1e12, when: is("rhombus") },
      { key: "outer", label: "Outer radius", type: "number", min: 0, max: 1e12, when: is("ring") },
      { key: "inner", label: "Inner radius", type: "number", min: 0, max: 1e12, when: is("ring") },
    ],
  },
  async run(_, o) {
    const pos = (k: keyof Opt, label: string) => {
      const x = num(o[k], label, 0, 1e12);
      if (x <= 0) throw new ToolError(`${label} must be more than 0.`);
      return x;
    };
    let area: number;
    let per: number;
    let perName = "Perimeter";
    const more: [string, string][] = [];
    switch (o.shape) {
      case "square": {
        const s = pos("side", "Side");
        [area, per] = [s * s, 4 * s];
        more.push(["Diagonal", f(s * Math.SQRT2)]);
        break;
      }
      case "rect": {
        const [w, l] = [pos("w", "Width"), pos("l", "Length")];
        [area, per] = [w * l, 2 * (w + l)];
        more.push(["Diagonal", f(Math.hypot(w, l))]);
        break;
      }
      case "tri": {
        const s = [pos("s1", "Side 1"), pos("s2", "Side 2"), pos("s3", "Side 3")];
        const [x, y, z] = [...s].sort((p, q) => p - q);
        if (x! + y! <= z!)
          throw new ToolError(
            "Those sides can't form a triangle: the two shorter ones must add up to more than the longest.",
          );
        per = s[0]! + s[1]! + s[2]!;
        const hp = per / 2;
        area = Math.sqrt(hp * (hp - s[0]!) * (hp - s[1]!) * (hp - s[2]!));
        more.push(["Height onto side 1", f((2 * area) / s[0]!)]);
        break;
      }
      case "circle": {
        const r = pos("r", "Radius");
        [area, per, perName] = [Math.PI * r * r, 2 * Math.PI * r, "Circumference"];
        more.push(["Diameter", f(2 * r)]);
        break;
      }
      case "ellipse": {
        const [a, b] = [pos("rx", "Semi-axis a"), pos("ry", "Semi-axis b")];
        const h = ((a - b) / (a + b)) ** 2;
        area = Math.PI * a * b;
        per = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
        perName = "Perimeter (Ramanujan, very close)";
        break;
      }
      case "para": {
        const [b, s, h] = [pos("base", "Base"), pos("slant", "Slanted side"), pos("h", "Height")];
        if (h > s) throw new ToolError("The height can't be more than the slanted side.");
        [area, per] = [b * h, 2 * (b + s)];
        break;
      }
      case "trap": {
        const [a, b, h] = [pos("b1", "Parallel side 1"), pos("b2", "Parallel side 2"), pos("h", "Height")];
        const leg = Math.hypot(h, (a - b) / 2);
        [area, per] = [((a + b) / 2) * h, a + b + 2 * leg];
        more.push(["Each slanted side", f(leg)]);
        break;
      }
      case "rhombus": {
        const [p, q] = [pos("d1", "Diagonal 1"), pos("d2", "Diagonal 2")];
        const s = Math.hypot(p / 2, q / 2);
        [area, per] = [(p * q) / 2, 4 * s];
        more.push(["Side", f(s)]);
        break;
      }
      case "poly": {
        const n = num(o.n, "Number of sides", 3, 1000);
        if (!Number.isInteger(n)) throw new ToolError("The number of sides must be a whole number.");
        const s = pos("side", "Side");
        const ap = s / (2 * Math.tan(Math.PI / n));
        [area, per] = [(n * s * ap) / 2, n * s];
        more.push(
          ["Apothem (centre to side)", f(ap)],
          ["Circumradius (centre to corner)", f(s / (2 * Math.sin(Math.PI / n)))],
          ["Each interior angle", `${f(180 - 360 / n)}°`],
        );
        break;
      }
      case "ring": {
        const [R, r] = [pos("outer", "Outer radius"), pos("inner", "Inner radius")];
        if (r >= R) throw new ToolError("The inner radius must be smaller than the outer one.");
        [area, per, perName] = [Math.PI * (R * R - r * r), 2 * Math.PI * (R + r), "Both edges together"];
        more.push(["Ring width", f(R - r)]);
        break;
      }
      default:
        throw new ToolError("Pick a shape.");
    }
    if (!Number.isFinite(area) || !Number.isFinite(per)) throw new ToolError("Those sizes are too large.");
    return { primary: { label: "area", value: f(area) }, rows: [[perName, f(per)], ...more] };
  },
  examples: [
    {
      name: "rectangle",
      input: null,
      expect: (o) => o.primary.value === "40" && row(o, "Perimeter") === "26" && row(o, "Diagonal") === "9.4339811",
    },
    {
      name: "3-4-5 triangle",
      input: null,
      opts: { shape: "tri" },
      expect: (o) => o.primary.value === "6" && row(o, "Perimeter") === "12",
    },
    {
      name: "hexagon",
      input: null,
      opts: { shape: "poly", side: 2 },
      expect: (o) =>
        o.primary.value === "10.392305" &&
        row(o, "Apothem (centre to side)") === "1.7320508" &&
        row(o, "Each interior angle") === "120°",
    },
    {
      name: "ellipse",
      input: null,
      opts: { shape: "ellipse" },
      expect: (o) => o.primary.value === "47.12389" && row(o, "Perimeter (Ramanujan, very close)") === "25.526999",
    },
    {
      name: "edge: trapezoid",
      input: null,
      opts: { shape: "trap", h: 3 },
      expect: (o) => o.primary.value === "15" && row(o, "Perimeter") === "16.324555",
    },
    {
      name: "invalid: impossible triangle",
      input: null,
      opts: { shape: "tri", s1: 1, s2: 2, s3: 5 },
      error: "can't form",
    },
  ],
});
export default def;
