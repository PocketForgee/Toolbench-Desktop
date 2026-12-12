// Calendar dates as whole UTC days, so time zones and daylight saving never shift a count.
import { ToolError } from "../../core/types";

export const DAY = 86_400_000;
const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Today in the device's own calendar, as "2026-12-12". */
export function today(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "2026-12-12" (also 2026/12/12) to a UTC midnight timestamp; anything else is a ToolError naming the field. */
export function parseDate(s: unknown, field = "date"): number {
  const m = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*$/.exec(String(s ?? ""));
  if (!m) throw new ToolError(`Pick a ${field}, like 2026-12-12.`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (y < 1 || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d)
    throw new ToolError(`That ${field} doesn't exist.`);
  return t;
}

export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const weekday = (t: number) => WD[new Date(t).getUTCDay()]!;
/** "Sat, 12 Dec 2026": day first, month as a word, so no reader mixes up 03/04. */
export const longDate = (t: number) => {
  const d = new Date(t);
  return `${weekday(t).slice(0, 3)}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export const daysIn = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** Calendar difference a ≤ b: whole months while a + k months ≤ b (month ends clamp: 31 Jan + 1 month = 28 Feb), then days. */
export function ymd(a: number, b: number) {
  const A = new Date(a);
  const B = new Date(b);
  let k = (B.getUTCFullYear() - A.getUTCFullYear()) * 12 + B.getUTCMonth() - A.getUTCMonth();
  while (k > 0 && addMonths(a, k) > b) k--;
  const d = Math.round((b - addMonths(a, k)) / DAY);
  return { y: Math.floor(k / 12), m: k % 12, d };
}

/** Add months keeping the day, clamped to the month's end (31 Jan + 1 month = 28 Feb). */
export function addMonths(t: number, n: number) {
  const d = new Date(t);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + n;
  const y = Math.floor(total / 12);
  const m0 = total - y * 12;
  return Date.UTC(y, m0, Math.min(d.getUTCDate(), daysIn(y, m0)));
}

export const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
export const ymdText = ({ y, m, d }: { y: number; m: number; d: number }) =>
  [y && plural(y, "year"), m && plural(m, "month"), (d || (!y && !m)) && plural(d, "day")].filter(Boolean).join(", ");

/** "+05:30", "5.5", "-4", "UTC+1", "GMT-3:30" → minutes east of UTC. */
export function parseOffset(s: unknown): number {
  const t = String(s ?? "")
    .trim()
    .replace(/^(utc|gmt)\s*/i, "");
  if (t === "" || t === "Z" || t === "0") return 0;
  const m = /^([+-−])?(\d{1,2})(?::?(\d{2})|\.(\d+))?$/.exec(t);
  if (!m) throw new ToolError(`Write the UTC offset like +05:30 or -4 ("${t.slice(0, 12)}").`);
  const mins = +m[2]! * 60 + (m[3] ? +m[3] : m[4] ? Math.round(Number(`0.${m[4]}`) * 60) : 0);
  if (mins > 14 * 60 || (m[3] && +m[3] >= 60)) throw new ToolError("UTC offsets run from −12:00 to +14:00.");
  return m[1] === "-" || m[1] === "−" ? -mins : mins;
}
export const hhmm = (ms: number, offsetMin: number) =>
  new Date(ms + offsetMin * 60000 + 30000).toISOString().slice(11, 16);

/** Minutes east of UTC in an IANA zone at a moment; a ToolError for an unknown zone. */
export function zoneOffset(ms: number, tz: string): number {
  let f: Intl.DateTimeFormat;
  try {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    throw new ToolError(
      `"${String(tz).slice(0, 40)}" isn't a time zone. Use a name like Asia/Kolkata or Europe/London.`,
    );
  }
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour! % 24, +p.minute!, +p.second!);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** A wall-clock time in an IANA zone → UTC ms (for a time skipped by a clock change, the later reading). */
export function zonedToUtc(dayUtc: number, minutes: number, tz: string): number {
  const wall = dayUtc + minutes * 60000;
  let t = wall - zoneOffset(wall, tz) * 60000;
  t = wall - zoneOffset(t, tz) * 60000;
  return t;
}

/** "90", "45m", "1h", "1h30", "1:30", "2.5h" → minutes. */
export function minutesIn(s: unknown): number | null {
  const t = String(s ?? "")
    .trim()
    .toLowerCase();
  let m = /^(\d+):([0-5]\d)$/.exec(t);
  if (m) return +m[1]! * 60 + +m[2]!;
  m = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m?(?:in(?:utes?|s)?)?)?$/.exec(t);
  if (m && (m[1] || m[2])) return Math.round((m[1] ? +m[1] * 60 : 0) + (m[2] ? +m[2] : 0));
  return null;
}

/** "09:30" → minutes after midnight. */
export function clockIn(s: unknown, field = "time"): number {
  const m = /^\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/.exec(String(s ?? ""));
  if (!m) throw new ToolError(`Write the ${field} as HH:MM, like 09:30.`);
  return +m[1]! * 60 + +m[2]!;
}
export const clockOut = (min: number) =>
  `${String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String(((min % 60) + 60) % 60).padStart(2, "0")}`;
