import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { question: string; pros: string; cons: string };

/** "Higher pay, 3" or "Higher pay" (weight 1); weights 1–5. */
function items(s: unknown, what: string) {
  return String(s ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(.*?)(?:\s*[,:]\s*(\d+))?$/s.exec(l)!;
      const w = m[2] ? +m[2] : 1;
      if (w < 1 || w > 5) throw new ToolError(`${what}: weights run from 1 to 5 ("${l.slice(0, 30)}").`);
      return { text: m[1]!, w };
    });
}

// Each pro and con gets a weight from 1 (minor) to 5 (decisive); the balance is pros − cons. Check: pros 3 + 2 + 3
// = 8, cons 2 + 3 = 5 → leans yes by 3 (62% for).
const def = calc<Opt>({
  id: "pros-and-cons-list",
  name: "Pros & Cons List",
  category: "Productivity",
  keywords: [
    "pros and cons",
    "pros cons list",
    "weigh a decision",
    "should i",
    "benjamin franklin method",
    "decision helper",
  ],
  about: "List the pros and cons of a decision, weight how much each matters from 1 to 5, and see which way it leans.",
  options: {
    defaults: {
      question: "Take the new job?",
      pros: "Higher pay, 3\nBetter title, 2\nLearn new skills, 3",
      cons: "Longer commute, 2\nLeave a good team, 3",
    },
    fields: [
      { key: "question", label: "Decision", type: "text" },
      { key: "pros", label: "Pros: one a line, weight 1–5 after a comma", type: "text", multiline: true },
      { key: "cons", label: "Cons", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const pros = items(o.pros, "Pros");
    const cons = items(o.cons, "Cons");
    if (!pros.length && !cons.length) throw new ToolError("Add a pro or a con.");
    const p = pros.reduce((a, x) => a + x.w, 0);
    const c = cons.reduce((a, x) => a + x.w, 0);
    const d = p - c;
    const verdict = d > 0 ? `Leans yes by ${d}` : d < 0 ? `Leans no by ${-d}` : "Evenly balanced";
    const n = Math.max(pros.length, cons.length);
    return {
      primary: { label: String(o.question ?? "").trim() || "verdict", value: verdict },
      rows: [
        ["Pros", `${p} from ${pros.length}`],
        ["Cons", `${c} from ${cons.length}`],
        ["For", `${p + c ? Math.round((p / (p + c)) * 100) : 50}%`],
      ],
      table: {
        caption: "Side by side",
        head: ["Pros", "Cons"],
        rows: Array.from({ length: n }, (_, i) => [
          pros[i] ? `${pros[i]!.text} (${pros[i]!.w})` : "",
          cons[i] ? `${cons[i]!.text} (${cons[i]!.w})` : "",
        ]),
      },
      note:
        d !== 0 && Math.abs(d) <= 2 ? "Close call: sleep on it, or look for what would change a weight." : undefined,
    };
  },
  examples: [
    { name: "job offer", input: null, expect: (o) => o.primary.value === "Leans yes by 3" && row(o, "For") === "62%" },
    {
      name: "unweighted lines count 1",
      input: null,
      opts: { pros: "A\nB", cons: "C" },
      expect: (o) => o.primary.value === "Leans yes by 1",
    },
    {
      name: "edge: only cons",
      input: null,
      opts: { pros: "", cons: "Cost, 4" },
      expect: (o) => o.primary.value === "Leans no by 4" && row(o, "For") === "0%",
    },
    { name: "invalid: weight 9", input: null, opts: { pros: "Pay, 9" }, error: "1 to 5" },
  ],
});
export default def;
