import { ToolError } from "../../core/types";
import { parse, unknowns } from "../_lib/algebra";
import { calc, row } from "../_lib/calc";
import { mathjs, run, show } from "../_lib/mathx";

type Opt = { f: string; v: string; order: number; at: string };

/** mathjs writes "3 * x ^ 2"; people write 3·x^2. */
export const pretty = (s: string) => s.replace(/ \^ /g, "^").replace(/ \* /g, "·").replace(/\s+/g, " ");

// Symbolic differentiation with mathjs, simplified after each step. Checks: d/dx (x^3 + 2x) = 3·x^2 + 2, at x = 2 → 14;
// d/dx sin(x)·x = x·cos(x) + sin(x).
const def = calc<Opt>({
  id: "derivative-calculator",
  name: "Derivative Calculator",
  category: "Math",
  keywords: [
    "derivative calculator",
    "differentiate",
    "d/dx",
    "second derivative",
    "slope of a curve",
    "calculus derivative",
  ],
  about:
    "The derivative of a function, symbolically (first to fifth), simplified, and its value at a point: the slope of the curve there.",
  options: {
    defaults: { f: "x^3 + 2x", v: "x", order: 1, at: "2" },
    fields: [
      { key: "f", label: "f(x)", type: "text", placeholder: "x^2 * sin(x)" },
      { key: "v", label: "With respect to", type: "text" },
      {
        key: "order",
        label: "Order",
        type: "segmented",
        choices: [
          [1, "f′"],
          [2, "f″"],
          [3, "f‴"],
          [4, "4th"],
          [5, "5th"],
        ],
      },
      { key: "at", label: "Value at (optional)", type: "text", placeholder: "pi/2" },
    ],
  },
  async run(_, o) {
    const m = mathjs();
    const src = String(o.f ?? "").trim();
    if (!src) throw new ToolError("Type a function, like x^2 * sin(x).");
    if (src.length > 300) throw new ToolError("That function is too long.");
    const v = String(o.v ?? "").trim() || "x";
    if (!/^[A-Za-z]\w{0,9}$/.test(v)) throw new ToolError("The variable must be a name like x or t.");
    const order = o.order;
    if (typeof order !== "number" || !Number.isInteger(order) || order < 1 || order > 5)
      throw new ToolError("The order must be 1 to 5.");
    let node = parse(m, src);
    const others = unknowns(node).filter((n) => n !== v);
    for (let k = 0; k < order; k++) node = run(() => m.simplify(m.derivative(node, v)));
    const text = pretty(node.toString());
    const rows: [string, string][] = [];
    const at = String(o.at ?? "").trim();
    if (at) {
      const x = run(() => m.evaluate(at.replace(/π/g, "pi"))) as unknown;
      if (typeof x !== "number" || !Number.isFinite(x))
        throw new ToolError("The point must be a number, like 2 or pi/2.");
      if (others.length) rows.push(["At that point", `needs values for ${others.join(", ")}`]);
      else rows.push([`At ${v} = ${at}`, run(() => show(m, node.evaluate({ [v]: x }), 10))]);
    }
    const name = ["f′", "f″", "f‴", "f⁽⁴⁾", "f⁽⁵⁾"][order - 1]!;
    return { primary: { label: `${name}(${v})`, value: text }, rows };
  },
  examples: [
    {
      name: "polynomial at a point",
      input: null,
      expect: (o) => o.primary.value === "3·x^2 + 2" && row(o, "At x = 2") === "14",
    },
    {
      name: "product rule",
      input: null,
      opts: { f: "x*sin(x)", at: "" },
      expect: (o) => o.primary.value === "sin(x) + x·cos(x)",
    },
    {
      name: "second derivative in t",
      input: null,
      opts: { f: "t^4", v: "t", order: 2, at: "1" },
      expect: (o) => o.primary.label === "f″(t)" && o.primary.value === "12·t^2" && row(o, "At t = 1") === "12",
    },
    {
      name: "edge: another letter stays as a constant",
      input: null,
      opts: { f: "a*x^2", at: "3" },
      expect: (o) => o.primary.value === "2·a·x" && row(o, "At that point") === "needs values for a",
    },
    { name: "invalid: nonsense", input: null, opts: { f: "x +* 2" }, error: "Value expected" },
  ],
});
export default def;
