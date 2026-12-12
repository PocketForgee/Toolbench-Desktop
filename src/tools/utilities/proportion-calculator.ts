import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc } from "../_lib/calc";

type Opt = { a: number; b: number; c: number; direct: string };

const def = calc<Opt>({
  id: "proportion-calculator",
  name: "Proportion Calculator",
  category: "Utilities",
  keywords: ["proportion", "rule of three", "cross multiply", "a/b = c/x", "solve for x", "inverse proportion"],
  about: "Solves A : B = C : x by cross-multiplying (the rule of three), directly or inversely proportional.",
  options: {
    defaults: { a: 3, b: 12, c: 5, direct: "direct" },
    fields: [
      {
        key: "direct",
        label: "Kind",
        type: "segmented",
        choices: [
          ["direct", "Direct (more → more)"],
          ["inverse", "Inverse (more → less)"],
        ],
      },
      { key: "a", label: "A", type: "number" },
      { key: "b", label: "is to B", type: "number" },
      { key: "c", label: "as C", type: "number" },
    ],
  },
  async run(_, { a, b, c, direct }) {
    if (![a, b, c].every(Number.isFinite)) throw new ToolError("Enter A, B and C.");
    if (direct !== "direct" && direct !== "inverse") throw new ToolError("Pick direct or inverse.");
    if (direct === "direct") {
      if (a === 0) throw new ToolError("A can't be 0.");
      return { primary: { label: `x = B × C ÷ A`, value: fmtSig((b * c) / a) } };
    }
    if (c === 0) throw new ToolError("C can't be 0.");
    return { primary: { label: `x = A × B ÷ C (inverse)`, value: fmtSig((a * b) / c) } };
  },
  examples: [
    { name: "3 is to 12 as 5 is to 20", input: null, expect: (o) => o.primary.value === "20" },
    {
      name: "inverse: 4 workers take 6 days, 8 take 3",
      input: null,
      opts: { direct: "inverse", a: 4, b: 6, c: 8 },
      expect: (o) => o.primary.value === "3",
    },
    {
      name: "edge: decimals stay exact",
      input: null,
      opts: { a: 0.3, b: 0.1, c: 3 },
      expect: (o) => o.primary.value === "1",
    },
    { name: "invalid: A is 0", input: null, opts: { a: 0 }, error: "can't be 0" },
  ],
});
export default def;
