import { ToolError } from "../../core/types";
import { linear, parse, qDec, qText, sides, terms, unknowns } from "../_lib/algebra";
import { calc, row } from "../_lib/calc";
import { div, Q } from "../_lib/rational";
import { mathjs, run, show } from "../_lib/mathx";

type Opt = { eq: string };

// ax + b = 0 after moving everything to one side; coefficients found by evaluating, kept exact as fractions.
// Checks: 3x + 5 = 2x − 7 → x = −12; 2(x − 3) = x/2 + 1 → x = 14/3.
const def = calc<Opt>({
  id: "linear-equation-solver",
  name: "Linear Equation Solver",
  category: "Math",
  keywords: [
    "linear equation solver",
    "solve for x",
    "one variable equation",
    "algebra solver",
    "equation calculator",
    "solve equation steps",
  ],
  about:
    "Solve a one-unknown linear equation like 3x + 5 = 2x − 7 or 2(x − 3) = x/2 + 1, with the exact fraction, the rearranged form and a check.",
  options: {
    defaults: { eq: "2(x - 3) = x/2 + 1" },
    fields: [{ key: "eq", label: "Equation", type: "text", placeholder: "3x + 5 = 2x - 7" }],
  },
  async run(_, o) {
    const src = String(o.eq ?? "");
    const m = mathjs();
    const node = parse(m, sides(src));
    const vars = unknowns(node);
    if (vars.length > 1)
      throw new ToolError(`That has ${vars.length} unknowns (${vars.join(", ")}). Use the System of Equations Solver.`);
    const v = vars[0] ?? "x";
    const [c0, c1] = linear(node, [v], "That equation");
    if (c1!.p === 0n)
      return c0!.p === 0n
        ? { primary: { label: "solution", value: "Every value works" }, note: "Both sides are always equal." }
        : {
            primary: { label: "solution", value: "No solution" },
            note: "The unknown cancels out and the two sides never match.",
          };
    const x = div(Q(-c0!.p, c0!.q), c1!);
    const parts = src.includes("=") ? src.split("=") : [src, "0"];
    const scope = { [v]: Number(x.p) / Number(x.q) };
    const val = (s: string) => run(() => show(m, m.evaluate(s.replace(/²/g, "^2"), scope), 10));
    return {
      primary: { label: v, value: `${qText(x)}${qDec(x)}` },
      rows: [
        ["Rearranged", `${terms([c1!], [v], c0!)} = 0`],
        ["So", `${v} = ${qText(Q(-c0!.p, c0!.q))} ÷ ${qText(c1!)}`],
        ["Check", `left ${val(parts[0]!)}, right ${val(parts[1]!)}`],
      ],
    };
  },
  examples: [
    {
      name: "fractions",
      input: null,
      expect: (o) => o.primary.value === "14/3 ≈ 4.666666667" && row(o, "Rearranged") === "(3/2)x − 7 = 0",
    },
    {
      name: "whole answer",
      input: null,
      opts: { eq: "3x + 5 = 2x - 7" },
      expect: (o) => o.primary.value === "−12" && row(o, "Check") === "left -31, right -31",
    },
    {
      name: "decimals in y",
      input: null,
      opts: { eq: "0.5y + 1.25 = 3" },
      expect: (o) => o.primary.label === "y" && o.primary.value === "7/2 ≈ 3.5",
    },
    {
      name: "edge: no solution",
      input: null,
      opts: { eq: "x = x + 1" },
      expect: (o) => o.primary.value === "No solution",
    },
    { name: "invalid: squared", input: null, opts: { eq: "x^2 = 4" }, error: "isn't linear" },
  ],
});
export default def;
