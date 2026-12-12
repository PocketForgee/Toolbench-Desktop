import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d, rate, sum } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { items: string; shared: number; tax: number; tip: number };

// Each person's items, plus shared items split evenly, then tax and tip in proportion to what each ordered.
// Cross-checks: Asha 400, Ben 600, tax 10%, tip 5% → 460.00 and 690.00 (total 1,150); a shared 300 adds 150 each
// before tax; one person pays the whole bill.
const def = calc<Opt>({
  id: "split-bill-calculator",
  name: "Split Bill Calculator",
  category: "Finance",
  keywords: ["split bill", "split the check", "who owes what", "restaurant bill split", "share bill", "itemised split"],
  about:
    "Split a bill by what each person ordered, with shared dishes split evenly and tax and tip shared in proportion.",
  options: {
    defaults: { items: "Asha, 400\nBen, 600", shared: 0, tax: 10, tip: 5 },
    fields: [
      { key: "items", label: "One a line: name, what they ordered", type: "text", multiline: true },
      { key: "shared", label: "Shared items", type: "number", min: 0 },
      { key: "tax", label: "Tax", type: "number", min: 0, max: 100, step: 0.5, unit: "%" },
      { key: "tip", label: "Tip / service", type: "number", min: 0, max: 100, step: 0.5, unit: "%" },
    ],
  },
  async run(_, o) {
    const lines = String(o.items ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Enter one person a line: name, amount.");
    if (lines.length > 100) throw new ToolError("Up to 100 people.");
    const people = new Map<string, ReturnType<typeof d>>();
    for (const l of lines) {
      const m = /^(.*?)[,:\t]\s*([\d.,+\s]+)$/.exec(l);
      const parts = m ? m[2]!.split("+").map((x) => Number(x.replace(/[,\s]/g, ""))) : [];
      if (!m || !m[1]!.trim() || !parts.length || parts.some((x) => !Number.isFinite(x) || x < 0 || x > 1e12))
        throw new ToolError(`"${l.slice(0, 40)}": write name, amount (or 120 + 80).`);
      const name = m[1]!.trim();
      people.set(name, (people.get(name) ?? d(0)).plus(parts.reduce((s, x) => s + x, 0)));
    }
    const shared = amount(o.shared, "Shared items").div(people.size);
    const extra = rate(o.tax, "Tax", 0, 100)
      .plus(rate(o.tip, "Tip", 0, 100))
      .div(100)
      .plus(1);
    const shares = [...people].map(([n, v]) => [n, v.plus(shared).mul(extra)] as const);
    const total = sum(shares.map(([, v]) => v));
    return {
      primary: { label: "total", value: money(total) },
      rows: shares.map(([n, v]) => [n, money(v)] as [string, string]),
    };
  },
  examples: [
    {
      name: "Asha 400, Ben 600, 10% tax, 5% tip",
      input: null,
      expect: (o) => row(o, "Asha") === "460.00" && row(o, "Ben") === "690.00" && o.primary.value === "1,150.00",
    },
    {
      name: "a shared starter",
      input: null,
      opts: { shared: 300, tax: 0, tip: 0 },
      expect: (o) => row(o, "Asha") === "550.00",
    },
    {
      name: "edge: items added up",
      input: null,
      opts: { items: "Chen, 120 + 80", tax: 0, tip: 0 },
      expect: (o) => row(o, "Chen") === "200.00",
    },
    { name: "invalid: no amount", input: null, opts: { items: "Dev" }, error: "name, amount" },
  ],
});
export default def;
