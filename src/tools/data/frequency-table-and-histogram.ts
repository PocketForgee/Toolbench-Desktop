import { ToolError, type ToolDef } from "../../core/types";
import { aligned, asNum, col, fmt, isMissing, readTable } from "../_lib/table";

type Opt = { column: string; bins: number; sort: "count" | "value" };

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
const bar = (k: number, top: number) => "█".repeat(top ? Math.round((k / top) * 30) : 0);

const def: ToolDef<string, string, Opt> = {
  id: "frequency-table-and-histogram",
  name: "Frequency Table & Histogram",
  category: "Data",
  template: "text",
  keywords: ["frequency table", "histogram", "count values", "value counts", "frequency distribution", "bins"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Count how often each value appears, with its share, the running total and a bar. Numbers are grouped into equal ranges (a histogram). Paste one value per line, or a CSV and name the column.",
  options: {
    defaults: { column: "", bins: 0, sort: "count" },
    fields: [
      { key: "column", label: "Column (for a CSV)", type: "text", placeholder: "blank: one value per line" },
      { key: "bins", label: "Ranges for numbers (0: automatic)", type: "number", min: 0, max: 100 },
      {
        key: "sort",
        label: "Order text values by",
        type: "segmented",
        choices: [
          ["count", "Count"],
          ["value", "Value"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    let values: string[];
    if (String(o.column ?? "").trim()) {
      const t = readTable(text);
      const c = col(t.head, o.column);
      values = t.rows.map((r) => r[c] ?? "");
    } else values = text.split(/\r?\n/);
    values = values.map((v) => v.trim()).filter((v) => !isMissing(v));
    if (!values.length) throw new ToolError("There are no values to count.");
    const n = values.length;
    const nums = values.map(asNum);
    let rows: [string, number][];
    if (nums.every((x) => x !== null) && new Set(values).size > 12) {
      const xs = nums as number[];
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      const k = Math.max(1, Math.min(100, Math.round(Number(o.bins)) || Math.ceil(Math.log2(n) + 1)));
      const w = (hi - lo) / k || 1;
      const counts = Array<number>(k).fill(0);
      for (const x of xs) counts[Math.min(k - 1, Math.floor((x - lo) / w))]!++;
      rows = counts.map((c, i) => [`${fmt(lo + i * w)} – ${i === k - 1 ? "" : "<"}${fmt(lo + (i + 1) * w)}`, c]);
    } else {
      const m = new Map<string, number>();
      for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
      rows = [...m];
      rows.sort(
        o.sort === "value" ? (a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }) : (a, b) => b[1] - a[1],
      );
    }
    const top = Math.max(...rows.map((r) => r[1]));
    let run = 0;
    const lines = [["Value", "Count", "Share", "Total", ""]];
    for (const [v, c] of rows) {
      run += c;
      lines.push([v, String(c), pct(c / n), pct(run / n), bar(c, top)]);
    }
    return `${n} values, ${rows.length} ${rows.length === 1 ? "group" : "groups"}\n\n${aligned(lines, [false, true, true, true, false])}`;
  },
  examples: [
    {
      name: "text values",
      input: "red\nblue\nred\ngreen\nred\nblue",
      expect:
        "6 values, 3 groups\n\nValue  Count  Share  Total\nred        3    50%    50%  ██████████████████████████████\nblue       2  33.3%  83.3%  ████████████████████\ngreen      1  16.7%   100%  ██████████",
    },
    {
      name: "edge: numbers make ranges",
      input: Array.from({ length: 20 }, (_, i) => String(i)).join("\n"),
      opts: { bins: 4 },
      expect: (o) => o.includes("0 – <4.75") && o.includes("14.25 – 19") && o.startsWith("20 values, 4 groups"),
    },
    { name: "invalid: only gaps", input: "NA\n\n-", error: "no values" },
  ],
};
export default def;
