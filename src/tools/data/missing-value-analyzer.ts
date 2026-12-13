import type { ToolDef } from "../../core/types";
import { aligned, isMissing, readTable, writeCsv } from "../_lib/table";

type Opt = { mode: "report" | "drop" | "fill"; fill: string };

const def: ToolDef<string, string, Opt> = {
  id: "missing-value-analyzer",
  name: "Missing Value Analyzer",
  category: "Data",
  template: "text",
  keywords: ["missing values", "null values csv", "empty cells", "na values", "data completeness", "fill missing"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "See where a table has gaps: for each column how many cells are empty or say NA, N/A, null, none, NaN, - or ?. Then drop the rows with gaps or fill them with a value.",
  options: {
    defaults: { mode: "report", fill: "0" },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["report", "Report"],
          ["drop", "Drop rows with gaps"],
          ["fill", "Fill gaps"],
        ],
      },
      { key: "fill", label: "Fill with", type: "text", when: (o) => o.mode === "fill" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    if (o.mode === "drop") return writeCsv([head, ...rows.filter((r) => head.every((_, i) => !isMissing(r[i] ?? "")))]);
    if (o.mode === "fill")
      return writeCsv([
        head,
        ...rows.map((r) => r.map((v, i) => (i < head.length && isMissing(v) ? String(o.fill ?? "") : v))),
      ]);
    const n = rows.length;
    const pct = (k: number) => (n ? `${Math.round((k / n) * 1000) / 10}%` : "0%");
    const table = [
      ["Column", "Missing", "Share"],
      ...head.map((h, i) => {
        const k = rows.filter((r) => isMissing(r[i] ?? "")).length;
        return [h || `(column ${i + 1})`, String(k), pct(k)];
      }),
    ];
    const gappy = rows.filter((r) => head.some((_, i) => isMissing(r[i] ?? ""))).length;
    return `${gappy} of ${n} ${n === 1 ? "row has" : "rows have"} a gap (${pct(gappy)}).\n\n${aligned(table, [false, true, true])}`;
  },
  examples: [
    {
      name: "report",
      input: "name,age,city\nAna,34,Pune\nRavi,NA,\nMia,,Goa\nLeo,41,n/a",
      expect:
        "3 of 4 rows have a gap (75%).\n\nColumn  Missing  Share\nname          0     0%\nage           2    50%\ncity          2    50%",
    },
    { name: "edge: drop rows with gaps", input: "a,b\n1,\n2,3", opts: { mode: "drop" }, expect: "a,b\n2,3" },
    { name: "edge: fill", input: "a,b\n1,null\n-,3", opts: { mode: "fill", fill: "0" }, expect: "a,b\n1,0\n0,3" },
  ],
};
export default def;
