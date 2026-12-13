import type { ToolDef } from "../../core/types";
import { aligned, asNum, fmt, isMissing, kindOf, readTable } from "../_lib/table";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "csv-analyzer",
  name: "CSV Analyzer",
  category: "Data",
  template: "text",
  keywords: ["analyze csv", "csv summary", "column types", "csv profile", "describe data", "csv statistics"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A profile of a table: how many rows and columns, and for each column its type, how many cells are empty, how many distinct values, and the smallest, largest and average for numbers.",
  async run(text) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const lines: string[][] = [["Column", "Type", "Missing", "Distinct", "Min", "Max", "Mean"]];
    head.forEach((h, i) => {
      const vals = rows.map((r) => r[i] ?? "");
      const kind = kindOf(vals);
      const present = vals.filter((v) => !isMissing(v));
      const distinct = new Set(present.map((v) => v.trim())).size;
      let min = "";
      let max = "";
      let mean = "";
      if (kind === "number") {
        const ns = present.map((v) => asNum(v)!);
        min = fmt(Math.min(...ns));
        max = fmt(Math.max(...ns));
        mean = fmt(ns.reduce((a, b) => a + b, 0) / ns.length);
      } else if (kind === "date" || kind === "text") {
        const s = [...present].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        if (kind === "date") {
          min = s[0] ?? "";
          max = s[s.length - 1] ?? "";
        }
      }
      lines.push([
        h || `(column ${i + 1})`,
        kind,
        String(vals.length - present.length),
        String(distinct),
        min,
        max,
        mean,
      ]);
    });
    const ragged = rows.filter((r) => r.length > head.length).length;
    return [
      `${rows.length} ${rows.length === 1 ? "row" : "rows"} × ${head.length} ${head.length === 1 ? "column" : "columns"}${ragged ? ` (${ragged} rows have extra cells)` : ""}`,
      "",
      aligned(lines, [false, false, true, true, false, false, true]),
    ].join("\n");
  },
  examples: [
    {
      name: "mixed columns",
      input: "name,age,joined\nAna,34,2024-01-05\nRavi,,2023-11-30\nMia,28,2024-03-01",
      expect:
        "3 rows × 3 columns\n\nColumn  Type    Missing  Distinct  Min         Max         Mean\nname    text          0         3\nage     number        1         2  28          34            31\njoined  date          0         3  2023-11-30  2024-03-01",
    },
    {
      name: "edge: header only",
      input: "a;b",
      expect: (o) => o.startsWith("0 rows × 2 columns") && o.includes("empty"),
    },
    { name: "invalid: an open quote", input: 'a,b\n"x,1', error: "never closed" },
  ],
};
export default def;
