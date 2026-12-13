import { ToolError, type ToolDef } from "../../core/types";
import { chartSvg, type ChartType } from "../_lib/chart";
import { svgSrc } from "../_lib/svg";
import { asNum, col, cols, isMissing, readTable } from "../_lib/table";

type Opt = { type: ChartType; x: string; y: string; group: "none" | "sum" | "avg" | "count"; title: string };

const TYPES: [ChartType, string][] = [
  ["bar", "Bars"],
  ["hbar", "Sideways bars"],
  ["line", "Line"],
  ["area", "Area"],
  ["pie", "Pie"],
  ["donut", "Donut"],
  ["scatter", "Dots"],
];

/** Labels and series from a table: x column for labels, y columns (or every numeric column) as series. */
export function seriesOf(text: string, o: Opt) {
  const t = readTable(text);
  if (!t.rows.length) throw new ToolError("The table has a header but no rows.");
  const xi = o.x.trim() ? col(t.head, o.x, "Labels") : 0;
  const ys = o.y.trim()
    ? cols(t.head, o.y, "Values")
    : t.head
        .map((_, i) => i)
        .filter(
          (i) =>
            i !== xi &&
            t.rows.some((r) => asNum(r[i] ?? "") !== null) &&
            t.rows.every((r) => isMissing(r[i] ?? "") || asNum(r[i] ?? "") !== null),
        );
  if (o.group === "count") {
    const counts = new Map<string, number>();
    for (const r of t.rows) counts.set(r[xi] ?? "", (counts.get(r[xi] ?? "") ?? 0) + 1);
    return { labels: [...counts.keys()], series: [{ name: "count", values: [...counts.values()] }] };
  }
  if (!ys.length) throw new ToolError("No column of numbers to chart. Name one under Values, or count rows instead.");
  if (o.group === "none")
    return {
      labels: t.rows.map((r) => r[xi] ?? ""),
      series: ys.map((i) => ({ name: t.head[i]!, values: t.rows.map((r) => asNum(r[i] ?? "") ?? 0) })),
    };
  const by = new Map<string, number[][]>();
  for (const r of t.rows) {
    const k = r[xi] ?? "";
    const acc = by.get(k) ?? ys.map(() => []);
    ys.forEach((i, j) => {
      const v = asNum(r[i] ?? "");
      if (v !== null) acc[j]!.push(v);
    });
    by.set(k, acc);
  }
  const agg = (v: number[]) =>
    o.group === "sum" ? v.reduce((a, b) => a + b, 0) : v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  return {
    labels: [...by.keys()],
    series: ys.map((i, j) => ({
      name: `${o.group} of ${t.head[i]}`,
      values: [...by.values()].map((acc) => agg(acc[j]!)),
    })),
  };
}

const def: ToolDef<string, string, Opt> = {
  id: "csv-charts",
  name: "CSV Charts",
  category: "Data",
  template: "text",
  keywords: ["chart from csv", "graph csv", "plot data", "bar chart", "line chart", "pie chart", "visualize csv"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Draws a bar, line, area, pie or dot chart from a pasted table. Pick the label column and value columns (blank: every number column), and sum, average or count rows that share a label. The chart is an SVG you can copy or save.",
  options: {
    defaults: { type: "bar", x: "", y: "", group: "none", title: "" },
    fields: [
      { key: "type", label: "Chart", type: "select", choices: TYPES },
      { key: "x", label: "Labels column", type: "text", placeholder: "first column" },
      { key: "y", label: "Values columns", type: "text", placeholder: "every number column" },
      {
        key: "group",
        label: "Same label",
        type: "segmented",
        choices: [
          ["none", "Keep rows"],
          ["sum", "Sum"],
          ["avg", "Average"],
          ["count", "Count rows"],
        ],
      },
      { key: "title", label: "Title", type: "text" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { labels, series } = seriesOf(text, o);
    return chartSvg({
      type: o.type,
      labels,
      series: o.type === "pie" || o.type === "donut" ? series.slice(0, 1) : series,
      title: o.title,
    });
  },
  preview: (out) => (out ? [{ src: svgSrc(out), style: { background: "#ffffff" }, copy: out }] : []),
  examples: [
    {
      name: "sales by month as bars",
      input: "month,sales\nJan,120\nFeb,95\nMar,140",
      expect: (s) => s.startsWith("<svg") && (s.match(/<rect x=/g) ?? []).length === 3 && s.includes(">Feb<"),
    },
    {
      name: "edge: sum rows that share a label",
      input: "city,amount\nPune,10\nGoa,5\nPune,7",
      opts: { group: "sum", type: "hbar" },
      expect: (s) => s.includes(">Pune<") && (s.match(/<rect x="[\d.]+" y=/g) ?? []).length === 2,
    },
    {
      name: "edge: count rows into a pie",
      input: "fruit\napple\npear\napple",
      opts: { group: "count", type: "pie" },
      expect: (s) => s.includes("apple · 66.7%") && s.includes("pear · 33.3%"),
    },
    { name: "invalid: no number column", input: "a,b\nx,y", error: "No column of numbers" },
  ],
};
export default def;
