import { label, logTool, money, n, s, total, totalsBy } from "../_lib/log";

const CATS: [string, string][] = [
  ["stay", "Stay"],
  ["transport", "Transport"],
  ["food", "Food"],
  ["activities", "Activities and tickets"],
  ["shopping", "Shopping"],
  ["other", "Other"],
];

const def = logTool({
  id: "travel-budget-planner",
  name: "Travel Budget Planner",
  category: "Travel",
  keywords: [
    "travel budget",
    "trip expenses",
    "holiday budget",
    "travel expense tracker",
    "trip spending",
    "vacation cost",
  ],
  about:
    "Log trip spending by trip and category. See the latest trip's total, where the money went and the average a day. Works offline while you travel.",
  log: {
    noun: "expense",
    fields: [
      { key: "trip", label: "Trip", type: "text", required: true, placeholder: "Goa 2026" },
      { key: "amount", label: "Amount", type: "number", min: 0.01, max: 1e10, required: true },
      { key: "cat", label: "Category", type: "select", choices: CATS },
      { key: "note", label: "Note", type: "text", placeholder: "Hotel, 2 nights" },
    ],
    line: (r) => `${money(n(r, "amount"))} · ${label(CATS, s(r, "cat"))} · ${s(r, "trip")}`,
    summary(recs) {
      const last = [...recs].sort((a, b) => b.at - a.at)[0];
      if (!last) return [];
      const trip = s(last, "trip");
      const rs = recs.filter((r) => s(r, "trip") === trip);
      const days = new Set(rs.map((r) => new Date(r.at).toDateString())).size;
      const t = total(rs, "amount");
      return [
        [`${trip}: total`, money(t)],
        ["A day", `${money(t / Math.max(1, days))} (${days} days)`],
        ...totalsBy(rs, "cat", "amount").map(([k, v]): [string, string] => [label(CATS, k), money(v)]),
        ...totalsBy(recs, "trip", "amount")
          .filter(([k]) => k !== trip)
          .slice(0, 3)
          .map(([k, v]): [string, string] => [`${k}: total`, money(v)]),
      ];
    },
  },
});
export default def;
