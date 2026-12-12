import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { criteria: string; options: string; max: number };

const lines = (s: unknown) =>
  String(s ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

// Weighted scoring: each option's score on each criterion × that criterion's weight, summed, and shown as a share of
// the best possible. Check: weights 3, 5, 2; A scores 4, 3, 5 → 37; B 3, 5, 2 → 38 (76%), B wins by 1.
const def = calc<Opt>({
  id: "decision-matrix",
  name: "Decision Matrix",
  category: "Productivity",
  keywords: [
    "decision matrix",
    "weighted scoring",
    "pugh matrix",
    "compare options",
    "decision making",
    "prioritization matrix",
  ],
  about: "Compare options against weighted criteria: score each option, and the matrix ranks them by weighted total.",
  options: {
    defaults: {
      criteria: "Price: 3\nBattery: 5\nWeight: 2",
      options: "Laptop A: 4, 3, 5\nLaptop B: 3, 5, 2\nLaptop C: 5, 2, 3",
      max: 5,
    },
    fields: [
      { key: "criteria", label: "Criteria: name: weight", type: "text", multiline: true },
      { key: "options", label: "Options: name: score for each criterion, in order", type: "text", multiline: true },
      { key: "max", label: "Scores run from 1 to", type: "number", min: 2, max: 100, step: 1 },
    ],
  },
  async run(_, o) {
    const max = num(o.max, "Top score", 2, 100);
    const crit = lines(o.criteria).map((l) => {
      const m = /^(.+?)\s*[:=,]\s*(\d+(?:\.\d+)?)$/.exec(l);
      if (!m) throw new ToolError(`Criteria: write each as "name: weight" ("${l.slice(0, 30)}").`);
      return { name: m[1]!, w: +m[2]! };
    });
    if (!crit.length) throw new ToolError("Add at least one criterion.");
    if (crit.length > 20) throw new ToolError("Up to 20 criteria.");
    const opts = lines(o.options).map((l) => {
      const i = l.indexOf(":");
      if (i < 1) throw new ToolError(`Options: write each as "name: scores" ("${l.slice(0, 30)}").`);
      const s = l
        .slice(i + 1)
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number);
      if (s.length !== crit.length || s.some((x) => !Number.isFinite(x) || x < 0 || x > max))
        throw new ToolError(`${l.slice(0, i)}: give ${crit.length} scores from 0 to ${max}.`);
      return { name: l.slice(0, i).trim(), s, total: s.reduce((a, x, j) => a + x * crit[j]!.w, 0) };
    });
    if (opts.length < 2) throw new ToolError("Add at least two options to compare.");
    const best = crit.reduce((a, c) => a + c.w * max, 0);
    const ranked = [...opts].sort((a, b) => b.total - a.total);
    const tie = ranked[1]!.total === ranked[0]!.total;
    return {
      primary: {
        label: tie ? "tie at the top" : "best choice",
        value: tie
          ? ranked
              .filter((r) => r.total === ranked[0]!.total)
              .map((r) => r.name)
              .join(" = ")
          : ranked[0]!.name,
      },
      rows: ranked.map(
        (r) =>
          [r.name, `${+r.total.toFixed(2)} (${best ? Math.round((r.total / best) * 100) : 0}%)`] as [string, string],
      ),
      table: {
        caption: "Scores × weights",
        head: ["Option", ...crit.map((c) => `${c.name} ×${c.w}`), "Total"],
        rows: ranked.map((r) => [
          r.name,
          ...r.s.map((x, j) => String(+(x * crit[j]!.w).toFixed(2))),
          String(+r.total.toFixed(2)),
        ]),
      },
    };
  },
  examples: [
    {
      name: "three laptops",
      input: null,
      expect: (o) =>
        o.primary.value === "Laptop B" && row(o, "Laptop B") === "38 (76%)" && row(o, "Laptop A") === "37 (74%)",
    },
    {
      name: "a tie",
      input: null,
      opts: { options: "A: 1, 1, 1\nB: 1, 1, 1" },
      expect: (o) => o.primary.value === "A = B",
    },
    {
      name: "edge: one criterion",
      input: null,
      opts: { criteria: "Cost: 1", options: "X: 2\nY: 5" },
      expect: (o) => o.primary.value === "Y",
    },
    { name: "invalid: missing a score", input: null, opts: { options: "A: 4, 3\nB: 3, 5, 2" }, error: "give 3 scores" },
  ],
});
export default def;
