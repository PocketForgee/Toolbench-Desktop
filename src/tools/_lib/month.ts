import { ToolError } from "../../core/types";

const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-01" → months since year 0, for adding. */
export function monthIndex(v: unknown, what = "Start month") {
  const m = /^(\d{4})-(\d{2})$/.exec(String(v ?? "").trim());
  if (!m || +m[2]! < 1 || +m[2]! > 12) throw new ToolError(`${what}: write it as YYYY-MM, like 2027-01.`);
  return +m[1]! * 12 + +m[2]! - 1;
}
export const monthName = (i: number) => `${NAMES[i % 12]} ${Math.floor(i / 12)}`;
