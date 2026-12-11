// Reading a moment from text: Unix time in s / ms / µs / ns (told apart by size), or a date string.
import { ToolError } from "../../core/types";

export function parseMoment(text: string): { ms: number; read: string } {
  const s = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    const digits = s.replace(/^-/, "").split(".")[0]!.length;
    // 10 digits ≈ seconds (until 2286), 13 ms, 16 µs, 19 ns.
    const [ms, read] =
      digits <= 11
        ? [n * 1000, "Unix seconds"]
        : digits <= 14
          ? [n, "Unix milliseconds"]
          : digits <= 17
            ? [n / 1000, "Unix microseconds"]
            : [n / 1e6, "Unix nanoseconds"];
    if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15)
      throw new ToolError("That's outside the dates a computer can show.");
    return { ms, read };
  }
  const t = Date.parse(s);
  if (Number.isNaN(t))
    throw new ToolError(`“${s.slice(0, 40)}” isn't a date or a timestamp. Try 2026-12-12T10:30:00Z or 1765535400.`);
  return {
    ms: t,
    read:
      /([zZ]|[+-]\d\d:?\d\d)$/.test(s) || /^\d{4}-\d\d-\d\d$/.test(s) ? "Date (UTC)" : "Date (this phone's time zone)",
  };
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000_000],
  ["month", 2_592_000_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
  ["second", 1000],
];

/** "in 3 days", "2 hours ago": the largest whole unit. */
export function relative(ms: number, now: number) {
  const d = ms - now;
  const [unit, size] = UNITS.find(([, u]) => Math.abs(d) >= u) ?? ["second", 1000];
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.trunc(d / size), unit);
}

export const iso = (ms: number) => new Date(ms).toISOString();
export const local = (ms: number) => new Date(ms).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "long" });
