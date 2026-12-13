import type { LogRecord } from "../../core/types";
import { label, logTool, money, n, s, signed, thisMonth } from "../_lib/log";

const MODES: [string, string][] = [
  ["cash", "Cash"],
  ["bank", "Bank transfer"],
  ["upi", "UPI / wallet"],
  ["card", "Card"],
  ["cheque", "Cheque"],
];

export const balance = (rs: LogRecord[]) =>
  rs.reduce((a, r) => a + (s(r, "type") === "in" ? 1 : -1) * n(r, "amount"), 0);
const sumOf = (rs: LogRecord[], type: string) =>
  rs.filter((r) => s(r, "type") === type).reduce((a, r) => a + n(r, "amount"), 0);

const def = logTool({
  id: "cash-book-ledger",
  name: "Cash Book / Ledger",
  category: "Business",
  keywords: ["cash book", "ledger", "khata", "money in money out", "shop accounts", "daily cash register"],
  about:
    "Record money in and out with the party and payment mode. See the running balance, this month's totals and the balance by mode. Export CSV for your accountant.",
  log: {
    noun: "entry",
    fields: [
      {
        key: "type",
        label: "Type",
        type: "select",
        required: true,
        choices: [
          ["in", "Money in"],
          ["out", "Money out"],
        ],
      },
      { key: "amount", label: "Amount", type: "number", min: 0.01, max: 1e12, required: true },
      { key: "party", label: "Party", type: "text", placeholder: "Customer or supplier" },
      { key: "mode", label: "Mode", type: "select", choices: MODES },
      { key: "note", label: "Note", type: "text", placeholder: "Bill no., item" },
    ],
    line: (r) =>
      `${s(r, "type") === "in" ? "+" : "−"}${money(n(r, "amount"))}${s(r, "party") ? ` · ${s(r, "party")}` : ""}${s(r, "mode") ? ` · ${label(MODES, s(r, "mode"))}` : ""}`,
    summary(recs, now) {
      const m = thisMonth(recs, now);
      return [
        ["Balance", signed(balance(recs))],
        ["In this month", money(sumOf(m, "in"))],
        ["Out this month", money(sumOf(m, "out"))],
        ...MODES.filter(([k]) => recs.some((r) => s(r, "mode") === k)).map(([k, l]): [string, string] => [
          `${l} balance`,
          signed(balance(recs.filter((r) => s(r, "mode") === k))),
        ]),
      ];
    },
  },
});
export default def;
