import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { d, sum } from "../_lib/fin";
import { money } from "../_lib/money";
import type { Dec } from "../_lib/money";

type Opt = { spends: string; people: string };

/** Fewest transfers (greedy: largest debtor pays largest creditor), in cents so nothing is lost to rounding. */
export function settle(bal: Map<string, Dec>) {
  const cents = [...bal].map(([n, v]) => ({ n, c: v.mul(100).toDecimalPlaces(0).toNumber() }));
  const out: [string, string, number][] = [];
  for (let guard = 0; guard < 10000; guard++) {
    cents.sort((a, b) => a.c - b.c);
    const lo = cents[0]!;
    const hi = cents[cents.length - 1]!;
    if (lo.c >= 0 || hi.c <= 0) break;
    const x = Math.min(-lo.c, hi.c);
    out.push([lo.n, hi.n, x]);
    lo.c += x;
    hi.c -= x;
  }
  return out;
}

// Each line: who paid, how much, and for whom (blank = everyone). Each beneficiary owes an equal share, any odd cent
// goes to the first. Cross-checks: Asha paid 900 and Ben 300, both for all three → each owes 400; Chen pays Asha
// 400, Ben pays Asha 100 (2 transfers); all square → nothing to settle.
const def = calc<Opt>({
  id: "group-expense-settle-up",
  name: "Group Expense Settle-Up",
  category: "Finance",
  keywords: ["split expenses", "settle up", "who owes whom", "trip expenses", "group expenses", "splitwise"],
  about: "Shared trip or flat expenses: who paid what and for whom, then the fewest payments that square everyone up.",
  options: {
    defaults: { spends: "Asha, 900\nBen, 300", people: "Asha, Ben, Chen" },
    fields: [
      {
        key: "spends",
        label: "One a line: who paid, amount, for whom (blank = everyone)",
        type: "text",
        multiline: true,
      },
      { key: "people", label: "Everyone in the group", type: "text" },
    ],
  },
  async run(_, o) {
    const names = (s: string) =>
      s
        .split(/[,;&]|\band\b/)
        .map((x) => x.trim())
        .filter(Boolean);
    const group = new Set(names(String(o.people ?? "")));
    const lines = String(o.spends ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new ToolError("Enter one expense a line: who paid, amount.");
    if (lines.length > 1000) throw new ToolError("Up to 1,000 expenses.");
    const spends = lines.map((l) => {
      const [who, amt, ...rest] = l.split(",").map((x) => x.trim());
      const v = Number((amt ?? "").replace(/[\s₹$£€]/g, ""));
      if (!who || !amt || !Number.isFinite(v) || v < 0 || v > 1e12)
        throw new ToolError(`"${l.slice(0, 40)}": write who paid, amount, for whom.`);
      const forWhom = names(rest.join(","));
      group.add(who);
      forWhom.forEach((n) => group.add(n));
      return { who, v: d(v), forWhom };
    });
    if (group.size > 200) throw new ToolError("Up to 200 people.");
    const bal = new Map([...group].map((n) => [n, d(0)] as const));
    for (const s of spends) {
      const ben = s.forWhom.length ? s.forWhom : [...group];
      const cents = s.v.mul(100).toDecimalPlaces(0).toNumber();
      const share = Math.floor(cents / ben.length);
      bal.set(s.who, bal.get(s.who)!.plus(s.v));
      ben.forEach((n, i) =>
        bal.set(n, bal.get(n)!.minus(d(share + (i === 0 ? cents - share * ben.length : 0)).div(100))),
      );
    }
    const moves = settle(bal);
    return {
      primary: {
        label: "to settle up",
        value: moves.length ? `${moves.length} payment${moves.length > 1 ? "s" : ""}` : "All square",
      },
      rows: moves.map(([from, to, c]) => [`${from} pays ${to}`, money(c / 100)] as [string, string]),
      table: {
        caption: "Balances",
        head: ["Person", "Paid", "Share", "Balance"],
        rows: [...group].map((n) => {
          const paid = sum(spends.filter((s) => s.who === n).map((s) => s.v));
          return [n, money(paid), money(paid.minus(bal.get(n)!)), money(bal.get(n)!)];
        }),
      },
    };
  },
  examples: [
    {
      name: "Asha 900, Ben 300, three people",
      input: null,
      expect: (o) =>
        o.primary.value === "2 payments" &&
        row(o, "Chen pays Asha") === "400.00" &&
        row(o, "Ben pays Asha") === "100.00",
    },
    {
      name: "paid for some only",
      input: null,
      opts: { spends: "Asha, 100, Ben", people: "Asha, Ben" },
      expect: (o) => row(o, "Ben pays Asha") === "100.00",
    },
    {
      name: "edge: all square",
      input: null,
      opts: { spends: "Asha, 50\nBen, 50", people: "Asha, Ben" },
      expect: (o) => o.primary.value === "All square",
    },
    { name: "invalid: no amount", input: null, opts: { spends: "Asha" }, error: "who paid" },
  ],
});
export default def;
