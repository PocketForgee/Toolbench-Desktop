import { label, logTool, money, n, s, signed, thisMonth, totalsBy } from "../_lib/log";

const CATS: [string, string][] = [
  ["salary", "Salary and income"],
  ["food", "Food and groceries"],
  ["rent", "Rent and housing"],
  ["bills", "Bills and utilities"],
  ["transport", "Transport"],
  ["shopping", "Shopping"],
  ["health", "Health"],
  ["fun", "Eating out and fun"],
  ["saving", "Savings and investments"],
  ["other", "Other"],
];

const def = logTool({
  id: "monthly-budget-tracker",
  name: "Monthly Budget Tracker",
  category: "Finance",
  keywords: [
    "budget tracker",
    "expense tracker",
    "monthly budget",
    "spending log",
    "income and expenses",
    "money manager",
  ],
  about:
    "Log income and spending by category. See this month's income, spending, what's left and where most of it went. Export CSV for a spreadsheet.",
  log: {
    noun: "entry",
    fields: [
      {
        key: "type",
        label: "Type",
        type: "select",
        required: true,
        choices: [
          ["out", "Spent"],
          ["in", "Received"],
        ],
      },
      { key: "amount", label: "Amount", type: "number", min: 0.01, max: 1e10, required: true },
      { key: "cat", label: "Category", type: "select", choices: CATS },
      { key: "note", label: "Note", type: "text", placeholder: "Groceries" },
    ],
    line: (r) =>
      `${s(r, "type") === "in" ? "+" : "−"}${money(n(r, "amount"))} · ${label(CATS, s(r, "cat"))}${s(r, "note") ? ` · ${s(r, "note")}` : ""}`,
    summary(recs, now) {
      const m = thisMonth(recs, now);
      const inc = m.filter((r) => s(r, "type") === "in").reduce((a, r) => a + n(r, "amount"), 0);
      const spent = m.filter((r) => s(r, "type") === "out");
      const out = spent.reduce((a, r) => a + n(r, "amount"), 0);
      return [
        ["Received this month", money(inc)],
        ["Spent this month", money(out)],
        ["Left", signed(inc - out)],
        ...totalsBy(spent, "cat", "amount")
          .slice(0, 3)
          .map(([k, v]): [string, string] => [
            label(CATS, k),
            `${money(v)} (${out ? Math.round((v / out) * 100) : 0}%)`,
          ]),
      ];
    },
  },
});
export default def;
