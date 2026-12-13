// Boilerplate for log tools (src/studios/kit/LogStudio.tsx) and the sums their summaries share.
import { fmtMoney } from "../../core/format";
import type { Category, LogRecord, LogSpec, Platform, ToolDef } from "../../core/types";

type Def = {
  id: string;
  name: string;
  category: Category;
  keywords: string[];
  about: string;
  log: LogSpec;
  platforms?: Platform[];
};

export const logTool = (d: Def): ToolDef<null, null, Record<string, never>> => ({
  template: "studio",
  studio: () => import("../../studios/kit/LogStudio"),
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  run: async () => null,
  examples: [
    { name: "an entry added is listed, charted and kept after a restart", input: null },
    { name: "edge: editing an old entry keeps its date", input: null },
    { name: "invalid: a value out of range is refused with a reason", input: null },
  ],
  ...d,
});

export const n = (r: LogRecord, key: string) => (typeof r.data[key] === "number" ? (r.data[key] as number) : 0);
export const s = (r: LogRecord, key: string) => (typeof r.data[key] === "string" ? (r.data[key] as string) : "");

/** Records in the same calendar month as `now` (local time). */
export function thisMonth(recs: LogRecord[], now: number) {
  const d = new Date(now);
  return recs.filter((r) => {
    const x = new Date(r.at);
    return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth();
  });
}

export const total = (recs: LogRecord[], key: string) => recs.reduce((a, r) => a + n(r, key), 0);

/** Sums of `key` per value of `by`, biggest first. */
export function totalsBy(recs: LogRecord[], by: string, key: string) {
  const m = new Map<string, number>();
  for (const r of recs) m.set(s(r, by), (m.get(s(r, by)) ?? 0) + n(r, key));
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** A choice key's label, for summaries. */
export const label = (choices: [string, string][], k: string) => choices.find(([c]) => c === k)?.[1] ?? (k || "Other");

export const money = fmtMoney;
export const signed = (x: number) => (x >= 0 ? "+" : "") + fmtMoney(x);
