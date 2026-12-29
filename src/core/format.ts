// One number format everywhere (DESIGN.md §3, §10): 1,000 · 3.8 MB · −74% (true minus).

export const MINUS = "−";

/** Digit grouping (PHASE-04 locale rule): 12,34,567 for en-IN or when the user picks it, else 1,234,567. */
export type Grouping = "auto" | "intl" | "in";
const deviceIndian = () => typeof navigator !== "undefined" && /-IN$/i.test(navigator.language);
let indian = deviceIndian();
export function setGrouping(g: Grouping) {
  indian = g === "auto" ? deviceIndian() : g === "in";
}
const loc = () => (indian ? "en-IN" : "en-US");

/** Typed numbers: "," is the decimal mark where the device locale says so (1.234,5), else a group mark. */
export function parseNum(text: string) {
  const comma =
    typeof navigator !== "undefined" &&
    new Intl.NumberFormat(navigator.language).formatToParts(1.5).some((p) => p.type === "decimal" && p.value === ",");
  let t = text.replace(/−/g, "-").replace(/[\s\u00a0\u202f_']/g, "");
  t = comma ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  return t === "" ? NaN : Number(t);
}

export const fmtInt = (n: number) => Math.round(n).toLocaleString(loc());

export const fmtNum = (n: number, digits = 2) =>
  (n < 0 ? MINUS : "") + Math.abs(n).toLocaleString(loc(), { maximumFractionDigits: digits, minimumFractionDigits: 0 });

const SUP: Record<string, string> = {
  "-": "⁻",
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
};

/** A measured value to `sig` significant digits (float noise gone); very large or small ones as 1.6 × 10⁻¹⁹. */
export function fmtSig(n: number, sig = 10) {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a < 1e-6 || a >= 1e15) {
    const [m, e] = a.toExponential(Math.min(sig, 8) - 1).split("e");
    return `${n < 0 ? MINUS : ""}${String(Number(m))} × 10${e!.replace("+", "").replace(/./g, (c) => SUP[c] ?? c)}`;
  }
  return (n < 0 ? MINUS : "") + Number(a.toPrecision(sig)).toLocaleString(loc(), { maximumFractionDigits: 20 });
}

/** Exactly `digits` decimals: 12.50, 100.00. */
export const fmtFixed = (n: number, digits = 2) =>
  (n < 0 ? MINUS : "") +
  Math.abs(n).toLocaleString(loc(), { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtMoney = (n: number) =>
  (n < 0 ? MINUS : "") + Math.abs(n).toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtBytes(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function fmtPct(before: number, after: number) {
  if (!before) return "—";
  const p = Math.round(((after - before) / before) * 100);
  return (p > 0 ? "+" : p < 0 ? MINUS : "") + Math.abs(p) + "%";
}

/** "Today", "Yesterday", "Earlier this week", "Earlier": the dividers in Recent. */
export function dayGroup(at: number, now = Date.now()) {
  const d0 = new Date(now);
  d0.setHours(0, 0, 0, 0);
  const days = Math.floor((d0.getTime() - at) / 864e5) + 1;
  if (at >= d0.getTime()) return "Today";
  if (days <= 1) return "Yesterday";
  if (days < 7) return "Earlier this week";
  return "Earlier";
}

export function relTime(t: number, now = Date.now()) {
  const s = Math.round((now - t) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

/** Local calendar day as YYYY-MM-DD. */
export const dayOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "entries" for "entry", "days" for "day". */
export const plural = (noun: string) => `${noun.replace(/([^aeiou])y$/, "$1ie")}s`;
