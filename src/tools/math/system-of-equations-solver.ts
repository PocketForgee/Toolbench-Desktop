import { ToolError } from "../../core/types";
import { linear, parse, qDec, qText, solve, sides, terms, unknowns } from "../_lib/algebra";
import { calc, row } from "../_lib/calc";
import { Q } from "../_lib/rational";
import { mathjs } from "../_lib/mathx";

type Opt = { eqs: string };

// Exact Gauss–Jordan elimination. Checks: 2x + 3y = 7, x − y = 1 → (2, 1); the classic three-by-three
// x + y + z = 6, 2y + 5z = −4, 2x + 5y − z = 27 → (5, 3, −2).
const def = calc<Opt>({
  id: "system-of-equations-solver",
  name: "System of Equations Solver",
  category: "Math",
  keywords: [
    "system of equations solver",
    "simultaneous equations",
    "solve two equations",
    "linear system",
    "gaussian elimination",
    "3 variable equations",
  ],
  about:
    "Solve simultaneous linear equations, one per line, with up to 8 unknowns. Answers are exact fractions; it says when there is no solution or gives the general one when there are infinitely many.",
  options: {
    defaults: { eqs: "x + y + z = 6\n2y + 5z = -4\n2x + 5y - z = 27" },
    fields: [{ key: "eqs", label: "Equations, one per line", type: "text", multiline: true }],
  },
  async run(_, o) {
    const lines = String(o.eqs ?? "")
      .split(/\n|;/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Type the equations, one per line.");
    if (lines.length > 8) throw new ToolError("Up to 8 equations.");
    const m = mathjs();
    const nodes = lines.map((l) => parse(m, sides(l)));
    const vars = [...new Set(nodes.flatMap(unknowns))].sort((a, b) => a.length - b.length || a.localeCompare(b));
    if (!vars.length) throw new ToolError("There are no unknowns.");
    if (vars.length > 8) throw new ToolError("Up to 8 unknowns.");
    const rows = nodes.map((n, i) => linear(n, vars, `Equation ${i + 1}`));
    const s = solve(
      rows.map((r) => r.slice(1)),
      rows.map((r) => Q(-r[0]!.p, r[0]!.q)),
    );
    if (s.kind === "none")
      return {
        primary: { label: "solution", value: "No solution" },
        note: "The equations contradict each other (the lines or planes never all meet).",
      };
    if (s.kind === "many") {
      const n = vars.length;
      const general = s.pivots.map((c, i) => {
        const r = s.rref[i]!;
        return [
          vars[c]!,
          terms(
            s.free.map((f) => Q(-r[f]!.p, r[f]!.q)),
            s.free.map((f) => vars[f]!),
            r[n]!,
          ),
        ] as [string, string];
      });
      return {
        primary: { label: "solution", value: "Infinitely many" },
        rows: [
          ...general.map(([v, t]) => [v, t] as [string, string]),
          ...s.free.map((f) => [vars[f]!, "any value"] as [string, string]),
        ],
        note: `${s.free.length} unknown${s.free.length === 1 ? " is" : "s are"} free; the rest follow from ${s.free.length === 1 ? "it" : "them"}.`,
      };
    }
    return {
      primary: { label: vars.join(", "), value: s.x.map(qText).join(", ") },
      rows: s.x.map((x, i) => [vars[i]!, `${qText(x)}${qDec(x)}`] as [string, string]),
    };
  },
  examples: [
    { name: "three unknowns", input: null, expect: (o) => o.primary.value === "5, 3, −2" && row(o, "z") === "−2" },
    {
      name: "two lines",
      input: null,
      opts: { eqs: "2x + 3y = 7\nx - y = 1" },
      expect: (o) => o.primary.label === "x, y" && o.primary.value === "2, 1",
    },
    {
      name: "fractions",
      input: null,
      opts: { eqs: "a + 2b = 1\n3a - b = 2" },
      expect: (o) => row(o, "a") === "5/7 ≈ 0.7142857143" && row(o, "b") === "1/7 ≈ 0.1428571429",
    },
    {
      name: "edge: parallel lines",
      input: null,
      opts: { eqs: "x + y = 1\nx + y = 2" },
      expect: (o) => o.primary.value === "No solution",
    },
    {
      name: "edge: same line twice",
      input: null,
      opts: { eqs: "x + y = 2\n2x + 2y = 4" },
      expect: (o) => o.primary.value === "Infinitely many" && row(o, "x") === "−y + 2" && row(o, "y") === "any value",
    },
    { name: "invalid: not linear", input: null, opts: { eqs: "x*y = 2\nx + y = 3" }, error: "Equation 1 isn't linear" },
  ],
});
export default def;
