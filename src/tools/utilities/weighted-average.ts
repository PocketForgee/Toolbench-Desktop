import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { pairs: string };

const def = calc<Opt>({
  id: "weighted-average",
  name: "Weighted Average",
  category: "Utilities",
  keywords: ["weighted average", "weighted mean", "weights", "grade weighting", "weighted score"],
  about: "Each value counts by its weight: Σ(value × weight) ÷ Σweight. One value and its weight a line.",
  options: {
    defaults: { pairs: "85 30\n72 20\n90 50" },
    fields: [
      { key: "pairs", label: "Value and weight, one pair a line", type: "text", multiline: true, placeholder: "85 30" },
    ],
  },
  async run(_, { pairs }) {
    const lines = String(pairs ?? "")
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Enter a value and its weight on each line, like 85 30.");
    let sw = 0;
    let swx = 0;
    for (const l of lines) {
      const p = l
        .replace(/%/g, "")
        .split(/[\s,;:×x*]+/)
        .filter(Boolean)
        .map(Number);
      if (p.length !== 2 || !p.every(Number.isFinite))
        throw new ToolError(`"${l.slice(0, 30)}" needs a value and a weight.`);
      if (p[1]! < 0) throw new ToolError("Weights can't be negative.");
      sw += p[1]!;
      swx += p[0]! * p[1]!;
    }
    if (sw === 0) throw new ToolError("The weights add up to 0.");
    return {
      primary: { label: "weighted average", value: fmtSig(swx / sw) },
      rows: [
        ["Total weight", fmtSig(sw)],
        ["Lines", String(lines.length)],
      ],
    };
  },
  examples: [
    { name: "85×30 + 72×20 + 90×50 over 100 = 84.9", input: null, expect: (o) => o.primary.value === "84.9" },
    {
      name: "weights as percentages",
      input: null,
      opts: { pairs: "4 50%\n2 50%" },
      expect: (o) => o.primary.value === "3" && row(o, "Total weight") === "100",
    },
    {
      name: "edge: equal weights give the plain mean",
      input: null,
      opts: { pairs: "1 1\n2 1\n3 1" },
      expect: (o) => o.primary.value === "2",
    },
    { name: "invalid: only a value", input: null, opts: { pairs: "85" }, error: "needs a value and a weight" },
  ],
});
export default def;
