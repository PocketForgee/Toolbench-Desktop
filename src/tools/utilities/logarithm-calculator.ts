import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { x: number; base: number };

const def = calc<Opt>({
  id: "logarithm-calculator",
  name: "Logarithm Calculator",
  category: "Utilities",
  keywords: ["logarithm", "log", "ln", "log base 2", "log10", "natural log"],
  about: "log of x in any base, with ln, log₁₀ and log₂ alongside, and the antilog check.",
  options: {
    defaults: { x: 1000, base: 10 },
    fields: [
      { key: "x", label: "x", type: "number" },
      { key: "base", label: "Base", type: "number" },
    ],
  },
  async run(_, { x, base }) {
    if (!(x > 0) || !Number.isFinite(x)) throw new ToolError("x must be above 0: logarithms of 0 or less aren't real.");
    if (!(base > 0) || base === 1 || !Number.isFinite(base)) throw new ToolError("The base must be above 0 and not 1.");
    // Exact for powers of the base: log10(1000) is 2.9999999999999996 by division; Math.log10 and log2 are exact.
    const v = base === 10 ? Math.log10(x) : base === 2 ? Math.log2(x) : Math.log(x) / Math.log(base);
    return {
      primary: { label: `log base ${fmtSig(base)} of ${fmtSig(x)}`, value: fmtSig(v) },
      rows: [
        ["ln (base e)", fmtSig(Math.log(x))],
        ["log₁₀", fmtSig(Math.log10(x))],
        ["log₂", fmtSig(Math.log2(x))],
      ],
    };
  },
  examples: [
    { name: "log₁₀ 1000 = 3", input: null, expect: (o) => o.primary.value === "3" },
    { name: "log₃ 81 = 4", input: null, opts: { x: 81, base: 3 }, expect: (o) => o.primary.value === "4" },
    { name: "edge: ln e = 1", input: null, opts: { x: Math.E, base: 2 }, expect: (o) => row(o, "ln (base e)") === "1" },
    { name: "invalid: log of 0", input: null, opts: { x: 0 }, error: "above 0" },
  ],
});
export default def;
