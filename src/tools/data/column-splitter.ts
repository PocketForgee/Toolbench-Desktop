import { ToolError, type ToolDef } from "../../core/types";
import { col, readTable, writeCsv } from "../_lib/table";

type Opt = { column: string; by: string; parts: number; names: string; keep: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "column-splitter",
  name: "Column Splitter",
  category: "Data",
  template: "text",
  keywords: ["split column", "split full name", "text to columns", "separate column csv", "split by delimiter"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Split one column into several at a separator, like a full name into first and last or a date into day, month and year. The last part keeps the rest, so nothing is lost.",
  options: {
    defaults: { column: "1", by: " ", parts: 2, names: "", keep: false },
    fields: [
      { key: "column", label: "Column", type: "text", placeholder: "name or number" },
      { key: "by", label: "Split at", type: "text", placeholder: "space, -, /, @" },
      { key: "parts", label: "Into", type: "number", min: 2, max: 20, unit: "columns" },
      { key: "names", label: "New column names", type: "text", placeholder: "first, last" },
      { key: "keep", label: "Keep the original column", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const c = col(head, o.column);
    const by = String(o.by ?? "");
    if (!by) throw new ToolError("Enter what to split at.");
    const n = Math.round(Number(o.parts));
    if (!(n >= 2 && n <= 20)) throw new ToolError("Split into 2 to 20 columns.");
    const given = String(o.names ?? "")
      .split(",")
      .map((s) => s.trim());
    const names = Array.from({ length: n }, (_, i) => given[i] || `${head[c]} ${i + 1}`);
    const split = (v: string) => {
      const p = by === " " ? v.trim().split(/\s+/) : v.split(by);
      const out = p.slice(0, n - 1);
      if (p.length >= n) out.push(p.slice(n - 1).join(by === " " ? " " : by));
      while (out.length < n) out.push("");
      return out.map((s) => s.trim());
    };
    const at = (r: string[]) => [...r.slice(0, o.keep ? c + 1 : c), ...split(r[c] ?? ""), ...r.slice(c + 1)];
    return writeCsv([[...head.slice(0, o.keep ? c + 1 : c), ...names, ...head.slice(c + 1)], ...rows.map(at)]);
  },
  examples: [
    {
      name: "full name",
      input: "name,age\nAna Maria Lima,34\nRavi,28",
      opts: { names: "first, last" },
      expect: "first,last,age\nAna,Maria Lima,34\nRavi,,28",
    },
    {
      name: "edge: date into three, original kept",
      input: "d\n2026-12-13",
      opts: { column: "d", by: "-", parts: 3, keep: true },
      expect: "d,d 1,d 2,d 3\n2026-12-13,2026,12,13",
    },
    { name: "invalid: no separator", input: "a\n1", opts: { by: "" }, error: "what to split at" },
  ],
};
export default def;
