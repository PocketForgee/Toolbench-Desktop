// Pasted tables for the data tools: read with the header row, pick columns by name or number, write CSV back,
// tell numbers and gaps apart, and lay a table out in aligned columns.
import { ToolError } from "../../core/types";
import { parseCsv, sniff } from "./csv";

export type Table = { head: string[]; rows: string[][]; delim: string };

/** The first row is the header. Short rows are padded with empty cells so every row has a cell per column. */
export function readTable(text: string, delim?: string): Table {
  const d = delim || sniff(text);
  const all = parseCsv(text, d);
  const head = all.shift();
  if (!head) throw new ToolError("Paste a table: the column names on the first line, then one row per line.");
  const rows = all.map((r) => (r.length < head.length ? [...r, ...Array<string>(head.length - r.length).fill("")] : r));
  return { head, rows, delim: d };
}

/** One CSV cell, quoted only when it has to be (or always). */
export function cell(v: string, d = ",", always = false): string {
  const s = String(v ?? "");
  const must = always || s.includes(d) || /["\r\n]/.test(s) || /^\s|\s$/.test(s);
  return must ? `"${s.replace(/"/g, '""')}"` : s;
}

export const writeCsv = (rows: string[][], d = ",", always = false) =>
  rows.map((r) => r.map((v) => cell(v, d, always)).join(d)).join("\n");

/** A column by its name (any case) or its number from 1. */
export function col(head: string[], spec: unknown, what = "Column"): number {
  const s = String(spec ?? "").trim();
  if (!s) throw new ToolError(`${what}: name a column.`);
  let i = head.indexOf(s);
  if (i < 0) i = head.findIndex((h) => h.trim().toLowerCase() === s.toLowerCase());
  if (i < 0 && /^\d+$/.test(s) && +s >= 1 && +s <= head.length) i = +s - 1;
  if (i < 0) {
    const names = head.join(", ");
    throw new ToolError(
      `There's no column "${s}". The columns are: ${names.length > 200 ? names.slice(0, 200) + "…" : names}.`,
    );
  }
  return i;
}

/** Comma-separated column names or numbers. Empty gives []. */
export const cols = (head: string[], list: unknown, what = "Columns") =>
  String(list ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => col(head, s, what));

/** "1,234.50", "$12", "−3", "1e3" → a number; anything else → null. */
export function asNum(v: string): number | null {
  let s = v
    .trim()
    .replace(/^[$€£₹¥]\s?/, "")
    .replace(/−/g, "-");
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Empty, NA, N/A, null, none, NaN, -, ? count as missing. */
export const isMissing = (v: string) => /^(|na|n\/a|null|none|nan|nil|-|—|\?)$/i.test(v.trim());

const DATE = /^(\d{4}-\d{1,2}-\d{1,2}([T ]\d{1,2}:\d{2}(:\d{2})?)?|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/;
export type Kind = "number" | "date" | "yes/no" | "text" | "empty";

/** What a column holds, from its non-missing values. */
export function kindOf(values: string[]): Kind {
  const v = values.filter((x) => !isMissing(x));
  if (!v.length) return "empty";
  if (v.every((x) => asNum(x) !== null)) return "number";
  if (v.every((x) => DATE.test(x.trim()))) return "date";
  if (v.every((x) => /^(true|false|yes|no|y|n)$/i.test(x.trim()))) return "yes/no";
  return "text";
}

/** Numbers by value, everything else in natural order ("item 2" before "item 10"); missing values last. */
export function compare(a: string, b: string): number {
  const ma = isMissing(a);
  const mb = isMissing(b);
  if (ma || mb) return ma === mb ? 0 : ma ? 1 : -1;
  const x = asNum(a);
  const y = asNum(b);
  if (x !== null && y !== null) return x - y;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** A short number for reports: up to 6 significant digits, no trailing zeros. */
export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(+n.toPrecision(6)));

/** Rows laid out in columns padded with spaces, numbers to the right. */
export function aligned(rows: string[][], numeric?: boolean[]): string {
  const n = Math.max(0, ...rows.map((r) => r.length));
  const w = Array.from({ length: n }, (_, i) => Math.max(0, ...rows.map((r) => [...(r[i] ?? "")].length)));
  const right = numeric ?? Array.from({ length: n }, (_, i) => rows.slice(1).every((r) => asNum(r[i] ?? "") !== null));
  return rows
    .map((r) =>
      Array.from({ length: n }, (_, i) => {
        const v = (r[i] ?? "").replace(/\r?\n/g, " ");
        const pad = " ".repeat(Math.max(0, w[i]! - [...v].length));
        return right[i] ? pad + v : v + pad;
      })
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}
