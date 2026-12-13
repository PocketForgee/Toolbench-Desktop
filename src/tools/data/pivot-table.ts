import { ToolError, type ToolDef } from "../../core/types";
import { asNum, col, compare, fmt, readTable, writeCsv } from "../_lib/table";

type Agg = "sum" | "count" | "avg" | "min" | "max" | "distinct";
type Opt = { rows: string; cols: string; values: string; agg: Agg; totals: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "pivot-table",
  name: "Pivot Table",
  category: "Data",
  template: "text",
  keywords: ["pivot table", "group by", "summarize csv", "sum by category", "crosstab", "aggregate data"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Summarise a table: group rows by one column (and optionally spread another across the top), then sum, count, average, or take the smallest, largest or number of distinct values of a third. Totals are added on the right and at the bottom.",
  options: {
    defaults: { rows: "1", cols: "", values: "2", agg: "sum", totals: true },
    fields: [
      { key: "rows", label: "Group rows by", type: "text", placeholder: "region" },
      { key: "cols", label: "Spread across by (optional)", type: "text", placeholder: "month" },
      { key: "values", label: "Values from", type: "text", placeholder: "sales" },
      {
        key: "agg",
        label: "Work out",
        type: "select",
        choices: [
          ["sum", "Sum"],
          ["count", "Count"],
          ["avg", "Average"],
          ["min", "Smallest"],
          ["max", "Largest"],
          ["distinct", "Distinct values"],
        ],
      },
      { key: "totals", label: "Totals", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const r = col(head, o.rows, "Group rows by");
    const c = String(o.cols ?? "").trim() ? col(head, o.cols, "Spread across by") : -1;
    const v = col(head, o.values, "Values from");
    const agg: Agg = ["sum", "count", "avg", "min", "max", "distinct"].includes(o.agg) ? o.agg : "sum";
    const numeric = agg !== "count" && agg !== "distinct";
    const cells = new Map<string, string[]>();
    const rk = new Set<string>();
    const ck = new Set<string>();
    for (const row of rows) {
      const a = (row[r] ?? "").trim();
      const b = c < 0 ? "" : (row[c] ?? "").trim();
      rk.add(a);
      ck.add(b);
      const val = row[v] ?? "";
      if (numeric && val.trim() && asNum(val) === null)
        throw new ToolError(`"${val.slice(0, 20)}" in ${head[v]} isn't a number; use Count or Distinct for text.`);
      for (const k of [`${a}\u0000${b}`, `${a}\u0000\u0001`, `\u0001\u0000${b}`, `\u0001\u0000\u0001`]) {
        const list = cells.get(k) ?? [];
        list.push(val);
        cells.set(k, list);
      }
    }
    const work = (vals: string[] | undefined): string => {
      if (!vals) return "";
      if (agg === "count") return String(vals.filter((x) => x.trim()).length);
      if (agg === "distinct") return String(new Set(vals.map((x) => x.trim()).filter(Boolean)).size);
      const ns = vals.map(asNum).filter((x): x is number => x !== null);
      if (!ns.length) return "";
      const s = ns.reduce((p, q) => p + q, 0);
      return fmt(agg === "sum" ? s : agg === "avg" ? s / ns.length : agg === "min" ? Math.min(...ns) : Math.max(...ns));
    };
    const R = [...rk].sort(compare);
    const C = [...ck].sort(compare);
    const label = `${{ sum: "Sum", count: "Count", avg: "Average", min: "Min", max: "Max", distinct: "Distinct" }[agg]} of ${head[v]}`;
    const top = [
      head[r]!,
      ...(c < 0 ? [label] : C.map((x) => x || "(blank)")),
      ...(o.totals && c >= 0 ? ["Total"] : []),
    ];
    const body = R.map((a) => [
      a || "(blank)",
      ...C.map((b) => work(cells.get(`${a}\u0000${b}`))),
      ...(o.totals && c >= 0 ? [work(cells.get(`${a}\u0000\u0001`))] : []),
    ]);
    if (o.totals)
      body.push([
        "Total",
        ...C.map((b) => work(cells.get(`\u0001\u0000${b}`))),
        ...(c >= 0 ? [work(cells.get("\u0001\u0000\u0001"))] : []),
      ]);
    return writeCsv([top, ...body]);
  },
  examples: [
    {
      name: "sales by region and month",
      input: "region,month,sales\nNorth,Jan,10\nSouth,Jan,5\nNorth,Feb,7\nNorth,Jan,3",
      opts: { rows: "region", cols: "month", values: "sales" },
      expect: "region,Feb,Jan,Total\nNorth,7,13,20\nSouth,,5,5\nTotal,7,18,25",
    },
    {
      name: "edge: average, no spread",
      input: "team,score\na,4\nb,6\na,8",
      opts: { rows: "team", values: "score", agg: "avg", totals: false },
      expect: "team,Average of score\na,6\nb,6",
    },
    { name: "invalid: summing text", input: "a,b\nx,y", opts: { rows: "a", values: "b" }, error: "isn't a number" },
  ],
};
export default def;
