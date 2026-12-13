// Pure parts of the log studios: reading the add form, CSV export, and the numbers behind summaries.
import type { LogField, LogRecord } from "../../core/types";

/** Form strings → a record's data. Returns an error message instead when a value doesn't fit its field. */
export function readForm(
  fields: LogField[],
  form: Record<string, string | boolean>,
): Record<string, string | number | boolean> | string {
  const out: Record<string, string | number | boolean> = {};
  for (const f of fields) {
    const v = form[f.key];
    if (f.type === "toggle") {
      out[f.key] = !!v;
      continue;
    }
    const s = String(v ?? "").trim();
    if (!s) {
      if (f.required) return `Fill in ${f.label.toLowerCase()}.`;
      continue;
    }
    if (f.type === "number") {
      const n = Number(s.replace(",", "."));
      if (!Number.isFinite(n)) return `${f.label} must be a number.`;
      if (f.min != null && n < f.min) return `${f.label} can't be below ${f.min}.`;
      if (f.max != null && n > f.max) return `${f.label} can't be above ${f.max}.`;
      out[f.key] = n;
    } else if (f.type === "select") {
      if (!f.choices?.some(([k]) => k === s)) return `Pick ${f.label.toLowerCase()}.`;
      out[f.key] = s;
    } else out[f.key] = s.slice(0, 2000);
  }
  return out;
}

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every record as CSV: date, time, then one column per field (choice keys shown as their labels). */
export function toCsv(fields: LogField[], recs: LogRecord[]) {
  const head = ["Date", "Time", ...fields.map((f) => (f.unit ? `${f.label} (${f.unit})` : f.label))];
  const rows = [...recs]
    .sort((a, b) => a.at - b.at)
    .map((r) => {
      const d = new Date(r.at);
      const pad = (n: number) => String(n).padStart(2, "0");
      return [
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        `${pad(d.getHours())}:${pad(d.getMinutes())}`,
        ...fields.map((f) => {
          const v = r.data[f.key];
          if (f.type === "select") return f.choices?.find(([k]) => k === v)?.[1] ?? v ?? "";
          if (f.type === "toggle") return v ? "yes" : "no";
          return v ?? "";
        }),
      ];
    });
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Numeric values of `key`, oldest first. */
export const series = (recs: LogRecord[], key: string) =>
  [...recs]
    .sort((a, b) => a.at - b.at)
    .filter((r) => typeof r.data[key] === "number")
    .map((r) => ({ at: r.at, v: r.data[key] as number }));

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Records from the last `days` days before `now`. */
export const within = (recs: LogRecord[], now: number, days: number) =>
  recs.filter((r) => r.at > now - days * 86400000 && r.at <= now);

/** "<input type=datetime-local>" value for a time in ms (local time), and back. */
export function localInput(ms: number) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}
export const fromLocalInput = (s: string) => new Date(s).getTime();

/** A local date as YYYY-MM-DD. */
export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "Monday, 14 December 2026" for a YYYY-MM-DD date. */
export const longDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};
