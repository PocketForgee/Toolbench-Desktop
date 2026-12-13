import type { LogRecord } from "../../core/types";
import { logTool, money, n, s } from "../_lib/log";

const PER_YEAR: Record<string, number> = { week: 52, month: 12, quarter: 4, year: 1 };
const MONTHS: Record<string, number> = { month: 1, quarter: 3, year: 12 };
const CYCLES: [string, string][] = [
  ["month", "Monthly"],
  ["year", "Yearly"],
  ["quarter", "Every 3 months"],
  ["week", "Weekly"],
];

export const yearly = (r: LogRecord) => n(r, "price") * (PER_YEAR[s(r, "cycle")] ?? 12);

/** The next renewal on or after `now`, counting whole cycles from the start date. */
export function nextRenewal(r: LogRecord, now: number) {
  const step = (k: number) => {
    const x = new Date(r.at);
    if (s(r, "cycle") === "week") x.setDate(x.getDate() + 7 * k);
    else x.setMonth(x.getMonth() + k * (MONTHS[s(r, "cycle")] ?? 1));
    return x.getTime();
  };
  let k = 0;
  while (step(k) < now && k < 100000) k++;
  return step(k);
}

const def = logTool({
  id: "subscription-cost-tracker",
  name: "Subscription Cost Tracker",
  category: "Finance",
  keywords: [
    "subscription tracker",
    "recurring payments",
    "streaming costs",
    "monthly subscriptions",
    "renewal dates",
    "cancel subscriptions",
  ],
  about:
    "List your subscriptions with price, billing cycle and start date. See what they cost a month and a year, and which renew next. Delete one when you cancel it.",
  log: {
    noun: "subscription",
    fields: [
      { key: "name", label: "Name", type: "text", required: true, placeholder: "Music streaming" },
      { key: "price", label: "Price", type: "number", min: 0, max: 1e8, required: true },
      { key: "cycle", label: "Billed", type: "select", required: true, choices: CYCLES },
      { key: "note", label: "Note", type: "text" },
    ],
    line: (r) =>
      `${s(r, "name")} · ${money(n(r, "price"))} ${(CYCLES.find(([k]) => k === s(r, "cycle"))?.[1] ?? "").toLowerCase()}`,
    summary(recs, now) {
      const y = recs.reduce((a, r) => a + yearly(r), 0);
      const next = recs
        .map((r) => [r, nextRenewal(r, now)] as const)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 3);
      return [
        ["A month", money(y / 12)],
        ["A year", money(y)],
        ["Subscriptions", String(recs.length)],
        ...next.map(([r, t]): [string, string] => [`Renews: ${s(r, "name")}`, new Date(t).toLocaleDateString()]),
      ];
    },
  },
});
export default def;
