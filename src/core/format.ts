// One number format everywhere (DESIGN.md §3, §10): 1,000 · 3.8 MB · −74% (true minus).

export const MINUS = "−";

export const fmtInt = (n: number) => Math.round(n).toLocaleString("en-US");

export const fmtNum = (n: number, digits = 2) =>
  (n < 0 ? MINUS : "") +
  Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export const fmtMoney = (n: number) =>
  (n < 0 ? MINUS : "") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
