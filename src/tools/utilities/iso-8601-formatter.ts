import type { ToolDef } from "../../core/types";
import { zoneOffset } from "../_lib/dates";
import { parseMoment } from "../_lib/time";
import { isoWeek } from "./week-number";

type Opt = { zone: string };

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const offText = (m: number, colon = true) =>
  m === 0 && colon
    ? "Z"
    : `${m < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(m) / 60))}${colon ? ":" : ""}${pad(Math.abs(m) % 60)}`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// One moment written every standard way. Check: 2026-12-12T10:30:00Z in Asia/Kolkata → 2026-12-12T16:00:00+05:30,
// RFC 2822 "Sat, 12 Dec 2026 16:00:00 +0530", week date 2026-W50-6, ordinal date 2026-346.
const def: ToolDef<string, string, Opt> = {
  id: "iso-8601-formatter",
  name: "ISO 8601 Formatter",
  category: "Utilities",
  template: "text",
  keywords: ["iso 8601", "date format converter", "rfc 3339", "rfc 2822 date", "timestamp format", "week date"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Write a date and time in every standard format: ISO 8601 (extended, basic, week and ordinal dates), RFC 3339, RFC 2822 email dates, HTTP dates and Unix time, in the time zone you pick.",
  options: {
    defaults: { zone: "UTC" },
    fields: [
      { key: "zone", label: "Show in time zone", type: "text", placeholder: "UTC, Asia/Kolkata, Europe/Berlin" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { ms, read } = parseMoment(text);
    const zone = String(o.zone ?? "").trim() || "UTC";
    const m = zoneOffset(ms, zone);
    const t = new Date(Math.floor(ms / 1000) * 1000 + m * 60000);
    const [Y, Mo, D, h, mi, s] = [
      t.getUTCFullYear(),
      t.getUTCMonth() + 1,
      t.getUTCDate(),
      t.getUTCHours(),
      t.getUTCMinutes(),
      t.getUTCSeconds(),
    ];
    const date = `${pad(Y, 4)}-${pad(Mo)}-${pad(D)}`;
    const time = `${pad(h)}:${pad(mi)}:${pad(s)}`;
    const wk = isoWeek(Date.UTC(Y, Mo - 1, D));
    const doy = Math.round((Date.UTC(Y, Mo - 1, D) - Date.UTC(Y, 0, 1)) / 86400000) + 1;
    return [
      `Read as: ${read}`,
      `ISO 8601: ${date}T${time}${offText(m)}`,
      `ISO 8601 with milliseconds: ${date}T${time}.${pad(((ms % 1000) + 1000) % 1000, 3)}${offText(m)}`,
      `ISO 8601 basic: ${date.replace(/-/g, "")}T${time.replace(/:/g, "")}${offText(m, false).replace(/^\+0000$/, "Z")}`,
      `UTC: ${new Date(Math.floor(ms / 1000) * 1000).toISOString().replace(".000", "")}`,
      `RFC 3339: ${date} ${time}${offText(m)}`,
      `RFC 2822 (email): ${DAYS[t.getUTCDay()]}, ${pad(D)} ${MON[Mo - 1]} ${Y} ${time} ${offText(m, false)}`,
      `HTTP date: ${new Date(ms).toUTCString()}`,
      `Date only: ${date}`,
      `Week date: ${wk.year}-W${pad(wk.week)}-${wk.day}`,
      `Ordinal date: ${Y}-${pad(doy, 3)}`,
      `Unix seconds: ${Math.floor(ms / 1000)}`,
      `Unix milliseconds: ${Math.round(ms)}`,
    ].join("\n");
  },
  examples: [
    {
      name: "UTC moment shown in Kolkata",
      input: "2026-12-12T10:30:00Z",
      opts: { zone: "Asia/Kolkata" },
      expect: (s) =>
        s.includes("ISO 8601: 2026-12-12T16:00:00+05:30") &&
        s.includes("RFC 2822 (email): Sat, 12 Dec 2026 16:00:00 +0530") &&
        s.includes("Week date: 2026-W50-6") &&
        s.includes("Ordinal date: 2026-346"),
    },
    {
      name: "Unix seconds in UTC",
      input: "1765535400",
      expect: (s) => s.includes("ISO 8601: 2025-12-12T10:30:00Z") && s.includes("ISO 8601 basic: 20251212T103000Z"),
    },
    { name: "edge: empty", input: "", expect: "" },
    { name: "invalid: not a date", input: "next tuesday-ish", error: "isn't a date" },
  ],
};
export default def;
