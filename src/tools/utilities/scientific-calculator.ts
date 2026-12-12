import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { degreeScope, mathjs, run, show } from "../_lib/mathx";

type Opt = { expr: string; angle: string };

const def = calc<Opt>({
  id: "scientific-calculator",
  name: "Scientific Calculator",
  category: "Utilities",
  keywords: ["scientific calculator", "calculator", "sin cos tan", "log", "square root", "exponent"],
  about: "Type a sum the way you'd write it: 2(3 + 4)^2, sqrt(2), sin(30), 5!, ln(e), 15% of 80. Degrees or radians.",
  options: {
    defaults: { expr: "2(3 + 4)^2 / sin(30)", angle: "deg" },
    fields: [
      { key: "expr", label: "Expression", type: "text", placeholder: "2(3 + 4)^2" },
      {
        key: "angle",
        label: "Angles",
        type: "segmented",
        choices: [
          ["deg", "Degrees"],
          ["rad", "Radians"],
        ],
      },
    ],
  },
  async run(_, { expr, angle }) {
    const e = String(expr ?? "").trim();
    if (!e) throw new ToolError("Type a sum, like 2 + 2.");
    if (e.length > 1000) throw new ToolError("Enter up to 1,000 characters.");
    if (angle !== "deg" && angle !== "rad") throw new ToolError("Pick degrees or radians.");
    const m = mathjs();
    // "15% of 80" reads as 15% × 80; mathjs knows "%" as percent of 1.
    const src = e
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/π/g, "pi")
      .replace(/√/g, "sqrt")
      .replace(/(\d)\s*%\s*of\b/gi, "$1% *");
    const scope = angle === "deg" ? degreeScope(m) : new Map<string, unknown>();
    const v = run(() => m.evaluate(src, scope));
    const out = show(m, v);
    if (!out) throw new ToolError("That gives no value.");
    return {
      primary: { label: e, value: out },
      rows:
        typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)
          ? [["As a fraction", run(() => m.format(m.fraction(v), { fraction: "ratio" }))]]
          : [],
    };
  },
  examples: [
    { name: "2(3 + 4)^2 / sin(30°) = 196", input: null, expect: (o) => o.primary.value === "196" },
    { name: "15% of 80 = 12", input: null, opts: { expr: "15% of 80" }, expect: (o) => o.primary.value === "12" },
    {
      name: "edge: radians, sin(pi/6) = 0.5",
      input: null,
      opts: { expr: "sin(pi/6)", angle: "rad" },
      expect: (o) => o.primary.value === "0.5" && row(o, "As a fraction") === "1/2",
    },
    { name: "edge: 1/0 is infinity", input: null, opts: { expr: "1/0" }, expect: (o) => o.primary.value === "∞" },
    { name: "invalid: unknown name", input: null, opts: { expr: "foo + 1" }, error: "Unknown name: foo" },
  ],
});
export default def;
