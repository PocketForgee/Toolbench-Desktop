import { all, create, type MathJsInstance } from "mathjs";
import { ToolError } from "../../core/types";
import { tidy } from "../_lib/algebra";
import { calc, row } from "../_lib/calc";
import { run } from "../_lib/mathx";

type Opt = { expr: string; digits: number };

let inst: MathJsInstance | null = null;
/** One BigNumber instance, its precision set per calculation. */
const at = (p: number) => {
  inst ??= create(all!, { number: "BigNumber", precision: p });
  inst.config({ precision: p });
  return inst;
};

// mathjs BigNumbers (decimal.js) at the chosen precision. Whole numbers shorter than the precision are exact.
// Checks: 2^100 = 1267650600228229401496703205376 (31 digits); 30! = 265252859812191058636308480000000.
const def = calc<Opt>({
  id: "big-number-calculator",
  name: "Big Number Calculator",
  category: "Math",
  keywords: [
    "big number calculator",
    "arbitrary precision",
    "large factorial",
    "high precision calculator",
    "big integer",
    "many digits",
  ],
  about:
    "Arithmetic with very large or very precise numbers: 2^1000, 200!, the square root of 2 to 500 digits. Choose up to 2,000 significant digits.",
  options: {
    defaults: { expr: "2^100", digits: 100 },
    fields: [
      { key: "expr", label: "Expression", type: "text", placeholder: "factorial(50) / 3^20" },
      { key: "digits", label: "Significant digits", type: "number", min: 10, max: 2000, step: 10 },
    ],
  },
  async run(_, o) {
    const src = tidy(String(o.expr ?? ""))
      .replace(/(\d+)!/g, "factorial($1)")
      .trim();
    if (!src) throw new ToolError("Type an expression, like 2^1000.");
    if (src.length > 500) throw new ToolError("That expression is too long.");
    const d = o.digits;
    if (typeof d !== "number" || !Number.isInteger(d) || d < 10 || d > 2000)
      throw new ToolError("Significant digits must be a whole number from 10 to 2,000.");
    for (const m of src.matchAll(/factorial\((\d+)\)/g))
      if (+m[1]! > 5000) throw new ToolError("Factorials up to 5,000! only.");
    for (const m of src.matchAll(/\^\s*\(?\s*(\d+)/g))
      if (+m[1]! > 100000) throw new ToolError("Powers up to 100,000 only.");
    const m = at(d);
    const v = run(() => m.evaluate(src)) as unknown;
    if (!m.isBigNumber(v)) throw new ToolError("That doesn't give a single real number.");
    const b = v as unknown as {
      isFinite(): boolean;
      isInteger(): boolean;
      abs(): { toFixed(): string };
      isNegative(): boolean;
      toFixed(): string;
      toExponential(n?: number): string;
      toSignificantDigits(n: number): { toString(): string };
    };
    if (!b.isFinite()) throw new ToolError("The result is infinite or not a number.");
    const digits = b.isInteger() ? b.abs().toFixed().replace(/^0$/, "0").length : 0;
    const exact = b.isInteger() && digits <= d;
    const text = exact
      ? b.toFixed()
      : digits > d || /e/.test(b.toSignificantDigits(d).toString())
        ? b.toExponential(d - 1)
        : b.toSignificantDigits(d).toString();
    return {
      primary: {
        label: exact ? "exact" : `${d} significant digits`,
        value: text.replace(/^-/, "−").replace(/e\+?(-?\d+)$/, " × 10^$1"),
      },
      rows: b.isInteger() ? [["Digits", digits.toLocaleString("en-US")]] : [],
      note:
        b.isInteger() && !exact
          ? `The whole number has ${digits.toLocaleString("en-US")} digits; raise the precision to see them all.`
          : undefined,
    };
  },
  examples: [
    {
      name: "2 to the 100",
      input: null,
      expect: (o) => o.primary.value === "1267650600228229401496703205376" && row(o, "Digits") === "31",
    },
    {
      name: "30 factorial",
      input: null,
      opts: { expr: "30!" },
      expect: (o) => o.primary.value === "265252859812191058636308480000000",
    },
    {
      name: "root 2 to 50 digits",
      input: null,
      opts: { expr: "sqrt(2)", digits: 50 },
      expect: (o) => o.primary.value === "1.4142135623730950488016887242096980785696718753769",
    },
    {
      name: "edge: too long to show whole",
      input: null,
      opts: { expr: "2^1000", digits: 20 },
      expect: (o) => o.primary.value === "1.0715086071862673209 × 10^301" && row(o, "Digits") === "302",
    },
    { name: "invalid: huge factorial", input: null, opts: { expr: "factorial(100000)" }, error: "up to 5,000" },
  ],
});
export default def;
