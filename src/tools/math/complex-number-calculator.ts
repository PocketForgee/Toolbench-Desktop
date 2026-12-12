import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { mathjs, run } from "../_lib/mathx";
import { tidy } from "../_lib/algebra";

type Opt = { expr: string };

const f = (x: number) => (Math.abs(x) < 1e-12 ? "0" : String(+x.toPrecision(10)).replace("-", "−"));
/** 11 − 2i, 2i, −1 */
export function rect(re: number, im: number) {
  if (Math.abs(im) < 1e-12) return f(re);
  const i = Math.abs(im) === 1 ? "i" : `${f(Math.abs(im))}i`;
  if (Math.abs(re) < 1e-12) return `${im < 0 ? "−" : ""}${i}`;
  return `${f(re)} ${im < 0 ? "−" : "+"} ${i}`;
}

// mathjs does the arithmetic (i is the imaginary unit); results in rectangular, polar and exponential form.
// Checks: (3 + 4i)(1 − 2i) = 11 − 2i, |11 − 2i| = √125 = 11.18033989; sqrt(−4) = 2i; e^(iπ) = −1.
const def = calc<Opt>({
  id: "complex-number-calculator",
  name: "Complex Number Calculator",
  category: "Math",
  keywords: [
    "complex number calculator",
    "imaginary numbers",
    "polar form",
    "complex multiplication",
    "modulus argument",
    "a + bi",
  ],
  about:
    "Work out any expression with complex numbers, such as (3+4i)*(1-2i), sqrt(-4) or e^(i*pi), and see it in rectangular, polar and exponential form with its modulus, argument and conjugate.",
  options: {
    defaults: { expr: "(3+4i)*(1-2i)" },
    fields: [{ key: "expr", label: "Expression (use i)", type: "text", placeholder: "(3+4i)/(1-2i)" }],
  },
  async run(_, o) {
    const src = tidy(String(o.expr ?? "")).trim();
    if (!src) throw new ToolError("Type an expression, like (3+4i)*(1-2i).");
    if (src.length > 300) throw new ToolError("That expression is too long.");
    const m = mathjs();
    const v = run(() => m.evaluate(src)) as unknown;
    let re: number;
    let im: number;
    if (typeof v === "number") [re, im] = [v, 0];
    else if (v && typeof v === "object" && "re" in v && "im" in v)
      [re, im] = [Number((v as { re: number }).re), Number((v as { im: number }).im)];
    else throw new ToolError("That doesn't give a single number.");
    if (!Number.isFinite(re) || !Number.isFinite(im)) throw new ToolError("The result is infinite or not a number.");
    if (Math.abs(im) < 1e-12 * Math.max(1, Math.abs(re))) im = 0;
    if (Math.abs(re) < 1e-12 * Math.max(1, Math.abs(im))) re = 0;
    const r = Math.hypot(re, im);
    const th = Math.atan2(im, re);
    const deg = (th * 180) / Math.PI;
    return {
      primary: { label: "result", value: rect(re, im) },
      rows: [
        ["Modulus |z|", f(r)],
        ["Argument", `${f(deg)}° (${f(th)} rad)`],
        ["Polar", `${f(r)} ∠ ${f(deg)}°`],
        ["Exponential", `${f(r)}·e^(${f(th)}i)`],
        ["Conjugate", rect(re, -im)],
      ],
    };
  },
  examples: [
    {
      name: "multiply",
      input: null,
      expect: (o) =>
        o.primary.value === "11 − 2i" && row(o, "Modulus |z|") === "11.18033989" && row(o, "Conjugate") === "11 + 2i",
    },
    {
      name: "square root of a negative",
      input: null,
      opts: { expr: "sqrt(-4)" },
      expect: (o) => o.primary.value === "2i" && row(o, "Argument") === "90° (1.570796327 rad)",
    },
    { name: "Euler", input: null, opts: { expr: "e^(i*pi)" }, expect: (o) => o.primary.value === "−1" },
    { name: "edge: division", input: null, opts: { expr: "(1+i)/(1-i)" }, expect: (o) => o.primary.value === "i" },
    { name: "invalid: unknown name", input: null, opts: { expr: "3 + q" }, error: "Unknown name: q" },
  ],
});
export default def;
