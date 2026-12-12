import { calc, row } from "../_lib/calc";
import { evaluate, fracText, mixed, toDecimal } from "../_lib/rational";

type Opt = { expr: string };

const def = calc<Opt>({
  id: "fraction-calculator",
  name: "Fraction Calculator",
  category: "Utilities",
  keywords: [
    "fraction calculator",
    "add fractions",
    "simplify fraction",
    "mixed numbers",
    "multiply fractions",
    "divide fractions",
  ],
  about:
    "Works out fractions and mixed numbers exactly: 1 1/2 + 3/4 × (2/3 − 1/6). Answers in lowest terms, as a mixed number and a decimal.",
  options: {
    defaults: { expr: "1 1/2 + 3/4 × (2/3 - 1/6)" },
    fields: [{ key: "expr", label: "Fractions", type: "text", placeholder: "1 1/2 + 3/4" }],
  },
  async run(_, { expr }) {
    const r = evaluate(String(expr ?? ""));
    return {
      primary: { label: "in lowest terms", value: fracText(r) },
      rows: [
        ["Mixed number", mixed(r)],
        ["Decimal", toDecimal(r)],
      ],
    };
  },
  examples: [
    {
      name: "1 1/2 + 3/4 × (2/3 − 1/6) = 15/8",
      input: null,
      expect: (o) => o.primary.value === "15/8" && row(o, "Mixed number") === "1 7/8" && row(o, "Decimal") === "1.875",
    },
    { name: "1/3 + 1/6 = 1/2", input: null, opts: { expr: "1/3 + 1/6" }, expect: (o) => o.primary.value === "1/2" },
    {
      name: "edge: 1/3 never ends",
      input: null,
      opts: { expr: "2 ÷ 6" },
      expect: (o) => row(o, "Decimal") === "0.333333333333333…",
    },
    { name: "invalid: divide by 0", input: null, opts: { expr: "1/0" }, error: "Division by zero" },
  ],
});
export default def;
