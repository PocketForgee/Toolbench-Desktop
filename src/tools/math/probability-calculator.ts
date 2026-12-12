import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { sig } from "../_lib/stats";

type Opt = { pa: number; pb: number; rel: string; pab: number };

// For two events: independent means P(A and B) = P(A)·P(B); mutually exclusive means it is 0; or give it directly.
// Check: P(A) 0.5, P(B) 0.4 independent → and 0.2, or 0.7, neither 0.3, exactly one 0.5, A given B 0.5.
const def = calc<Opt>({
  id: "probability-calculator",
  name: "Probability Calculator",
  category: "Math",
  keywords: [
    "probability calculator",
    "independent events",
    "mutually exclusive",
    "conditional probability",
    "p(a and b)",
    "p(a or b)",
  ],
  about:
    "For two events A and B: the chance of both, either, neither, exactly one, and each given the other, when they are independent, mutually exclusive, or you know P(A and B).",
  options: {
    defaults: { pa: 0.5, pb: 0.4, rel: "ind", pab: 0.1 },
    fields: [
      { key: "pa", label: "P(A)", type: "number", min: 0, max: 1, step: 0.01 },
      { key: "pb", label: "P(B)", type: "number", min: 0, max: 1, step: 0.01 },
      {
        key: "rel",
        label: "A and B are",
        type: "segmented",
        choices: [
          ["ind", "Independent"],
          ["excl", "Mutually exclusive"],
          ["joint", "Given P(A and B)"],
        ],
      },
      { key: "pab", label: "P(A and B)", type: "number", min: 0, max: 1, step: 0.01, when: (o) => o.rel === "joint" },
    ],
  },
  async run(_, o) {
    const a = num(o.pa, "P(A)", 0, 1);
    const b = num(o.pb, "P(B)", 0, 1);
    const both =
      o.rel === "ind" ? a * b : o.rel === "excl" ? 0 : o.rel === "joint" ? num(o.pab, "P(A and B)", 0, 1) : NaN;
    if (Number.isNaN(both)) throw new ToolError("Pick how A and B are related.");
    if (both > Math.min(a, b) + 1e-12) throw new ToolError("P(A and B) can't be more than P(A) or P(B).");
    if (both < a + b - 1 - 1e-12)
      throw new ToolError(
        o.rel === "excl"
          ? "Exclusive events can't have P(A) + P(B) above 1."
          : "P(A and B) is too small: P(A or B) would be over 1.",
      );
    const either = a + b - both;
    const p = (x: number) => sig(Math.max(0, Math.min(1, x)), 6);
    return {
      primary: { label: "P(A and B)", value: p(both) },
      rows: [
        ["P(A or B)", p(either)],
        ["P(neither)", p(1 - either)],
        ["P(exactly one)", p(either - both)],
        ["P(not A)", p(1 - a)],
        ["P(not B)", p(1 - b)],
        ["P(A given B)", b ? p(both / b) : "undefined (P(B) is 0)"],
        ["P(B given A)", a ? p(both / a) : "undefined (P(A) is 0)"],
      ],
    };
  },
  examples: [
    {
      name: "independent",
      input: null,
      expect: (o) =>
        o.primary.value === "0.2" &&
        row(o, "P(A or B)") === "0.7" &&
        row(o, "P(neither)") === "0.3" &&
        row(o, "P(exactly one)") === "0.5" &&
        row(o, "P(A given B)") === "0.5",
    },
    {
      name: "mutually exclusive",
      input: null,
      opts: { rel: "excl" },
      expect: (o) => o.primary.value === "0" && row(o, "P(A or B)") === "0.9",
    },
    {
      name: "known overlap",
      input: null,
      opts: { rel: "joint", pab: 0.1 },
      expect: (o) => row(o, "P(B given A)") === "0.2",
    },
    {
      name: "edge: certain event",
      input: null,
      opts: { pa: 1 },
      expect: (o) => o.primary.value === "0.4" && row(o, "P(not A)") === "0",
    },
    { name: "invalid: impossible overlap", input: null, opts: { rel: "joint", pab: 0.6 }, error: "can't be more" },
  ],
});
export default def;
