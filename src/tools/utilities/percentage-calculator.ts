import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc } from "../_lib/calc";

type Mode = "of" | "is" | "add" | "off";
type Opt = { mode: Mode; a: number; b: number };

const def = calc<Opt>({
  id: "percentage-calculator",
  name: "Percentage Calculator",
  category: "Utilities",
  keywords: ["percentage", "percent of", "what percent", "% calculator", "add percent", "percentage off"],
  about: "X% of Y, X is what % of Y, and Y plus or minus X%.",
  options: {
    defaults: { mode: "of", a: 15, b: 200 },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["of", "X% of Y"],
          ["is", "X is ?% of Y"],
          ["add", "Y + X%"],
          ["off", "Y − X%"],
        ],
      },
      { key: "a", label: "X", type: "number" },
      { key: "b", label: "Y", type: "number" },
    ],
  },
  async run(_, { mode, a, b }) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new ToolError("Enter both numbers.");
    switch (mode) {
      case "of":
        return { primary: { label: `${fmtSig(a)}% of ${fmtSig(b)}`, value: fmtSig((a * b) / 100) } };
      case "is":
        if (b === 0) throw new ToolError("Y can't be 0: nothing is a percentage of 0.");
        return { primary: { label: `${fmtSig(a)} is this much of ${fmtSig(b)}`, value: `${fmtSig((a / b) * 100)}%` } };
      case "add":
      case "off": {
        const d = (a * b) / 100;
        const r = mode === "add" ? b + d : b - d;
        return {
          primary: { label: `${fmtSig(b)} ${mode === "add" ? "plus" : "minus"} ${fmtSig(a)}%`, value: fmtSig(r) },
          rows: [["The " + fmtSig(a) + "% itself", fmtSig(d)]],
        };
      }
      default:
        throw new ToolError("Pick what to find.");
    }
  },
  examples: [
    { name: "15% of 200 is 30", input: null, expect: (o) => o.primary.value === "30" },
    {
      name: "45 is 22.5% of 200",
      input: null,
      opts: { mode: "is", a: 45, b: 200 },
      expect: (o) => o.primary.value === "22.5%",
    },
    {
      name: "edge: 0.1 + 0.2 style float noise is gone",
      input: null,
      opts: { mode: "add", a: 10, b: 0.3 },
      expect: (o) => o.primary.value === "0.33",
    },
    { name: "invalid: a percentage of 0", input: null, opts: { mode: "is", a: 5, b: 0 }, error: "can't be 0" },
  ],
});
export default def;
