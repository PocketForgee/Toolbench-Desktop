import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { sig } from "../_lib/stats";

type Opt = { measured: number; actual: number };

// Percent error = |measured − actual| ÷ |actual| × 100. Percent difference compares two values with no "true" one:
// |a − b| ÷ ((a + b)/2) × 100. Check: measured 9.6, accepted 9.81 → 2.141% (under by 0.21).
const def = calc<Opt>({
  id: "percent-error-calculator",
  name: "Percent Error Calculator",
  category: "Math",
  keywords: [
    "percent error",
    "percentage error",
    "experimental error",
    "percent difference",
    "accuracy of measurement",
    "lab error calculator",
  ],
  about:
    "How far a measured value is from the accepted (true) value, as a percentage, with the signed error and the percent difference between the two.",
  options: {
    defaults: { measured: 9.6, actual: 9.81 },
    fields: [
      { key: "measured", label: "Measured (experimental) value", type: "number", min: -1e15, max: 1e15 },
      { key: "actual", label: "Accepted (true) value", type: "number", min: -1e15, max: 1e15 },
    ],
  },
  async run(_, o) {
    const m = num(o.measured, "Measured value", -1e15, 1e15);
    const a = num(o.actual, "Accepted value", -1e15, 1e15);
    if (a === 0) throw new ToolError("Percent error is undefined when the accepted value is 0.");
    const err = m - a;
    const pct = (Math.abs(err) / Math.abs(a)) * 100;
    const diff = m + a === 0 ? NaN : (Math.abs(err) / Math.abs((m + a) / 2)) * 100;
    return {
      primary: { label: "percent error", value: `${sig(pct)}%` },
      rows: [
        ["Error", `${err > 0 ? "+" : ""}${sig(err)} (${err > 0 ? "over" : err < 0 ? "under" : "exact"})`],
        ["Signed percent error", `${err > 0 ? "+" : ""}${sig((err / Math.abs(a)) * 100)}%`],
        ["Percent difference", Number.isFinite(diff) ? `${sig(diff)}%` : "undefined (the values add to 0)"],
      ],
    };
  },
  examples: [
    {
      name: "gravity in a lab",
      input: null,
      expect: (o) =>
        o.primary.value === "2.141%" &&
        row(o, "Error") === "−0.21 (under)" &&
        row(o, "Signed percent error") === "−2.141%",
    },
    {
      name: "over",
      input: null,
      opts: { measured: 105, actual: 100 },
      expect: (o) => o.primary.value === "5%" && row(o, "Percent difference") === "4.878%",
    },
    {
      name: "edge: exact",
      input: null,
      opts: { measured: 3, actual: 3 },
      expect: (o) => o.primary.value === "0%" && row(o, "Error") === "0 (exact)",
    },
    { name: "invalid: accepted value 0", input: null, opts: { actual: 0 }, error: "undefined" },
  ],
});
export default def;
