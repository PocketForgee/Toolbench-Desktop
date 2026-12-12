import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { from: string; value: number; angle: number };

const f = (x: number) => String(+x.toPrecision(8));

// Everything from one measurement. Checks: r 5 → C 31.415927, A 78.539816; a 90° arc of r 5 → 7.8539816, sector
// 19.634954, chord 7.0710678, segment 7.1349541.
const def = calc<Opt>({
  id: "circle-calculator",
  name: "Circle Calculator",
  category: "Math",
  keywords: ["circle calculator", "circumference", "area of a circle", "radius from area", "arc length", "sector area"],
  about:
    "From a circle's radius, diameter, circumference or area, find all the others; add an angle for the arc length, sector area, chord and segment.",
  options: {
    defaults: { from: "r", value: 5, angle: 0 },
    fields: [
      {
        key: "from",
        label: "I know the",
        type: "segmented",
        choices: [
          ["r", "Radius"],
          ["d", "Diameter"],
          ["c", "Circumference"],
          ["a", "Area"],
        ],
      },
      { key: "value", label: "Value", type: "number", min: 0, max: 1e12 },
      { key: "angle", label: "Angle for an arc or sector (0 to skip)", type: "number", min: 0, max: 360, unit: "°" },
    ],
  },
  async run(_, o) {
    const v = num(o.value, "Value", 0, 1e12);
    if (v <= 0) throw new ToolError("The value must be more than 0.");
    const r =
      o.from === "r"
        ? v
        : o.from === "d"
          ? v / 2
          : o.from === "c"
            ? v / (2 * Math.PI)
            : o.from === "a"
              ? Math.sqrt(v / Math.PI)
              : NaN;
    if (Number.isNaN(r)) throw new ToolError("Pick what you know.");
    const deg = num(o.angle, "Angle", 0, 360);
    const rows: [string, string][] = [
      ["Radius", f(r)],
      ["Diameter", f(2 * r)],
      ["Circumference", f(2 * Math.PI * r)],
      ["Area", f(Math.PI * r * r)],
    ];
    if (deg > 0) {
      const t = (deg * Math.PI) / 180;
      rows.push(
        ["Arc length", f(r * t)],
        ["Sector area", f((r * r * t) / 2)],
        ["Chord length", f(2 * r * Math.sin(t / 2))],
        ["Segment area", f(((r * r) / 2) * (t - Math.sin(t)))],
      );
    }
    return {
      primary: { label: o.from === "a" ? "radius" : "area", value: o.from === "a" ? f(r) : f(Math.PI * r * r) },
      rows,
    };
  },
  examples: [
    {
      name: "radius 5",
      input: null,
      expect: (o) =>
        o.primary.value === "78.539816" && row(o, "Circumference") === "31.415927" && row(o, "Diameter") === "10",
    },
    {
      name: "from the area",
      input: null,
      opts: { from: "a", value: 50 },
      expect: (o) => o.primary.value === "3.9894228",
    },
    {
      name: "quarter arc",
      input: null,
      opts: { angle: 90 },
      expect: (o) =>
        row(o, "Arc length") === "7.8539816" &&
        row(o, "Sector area") === "19.634954" &&
        row(o, "Chord length") === "7.0710678" &&
        row(o, "Segment area") === "7.1349541",
    },
    {
      name: "edge: from circumference",
      input: null,
      opts: { from: "c", value: 2 * Math.PI },
      expect: (o) => row(o, "Radius") === "1",
    },
    { name: "invalid: zero", input: null, opts: { value: 0 }, error: "more than 0" },
  ],
});
export default def;
