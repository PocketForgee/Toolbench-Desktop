import { ToolError, type ToolDef } from "../../core/types";
import { chartSvg, type ChartType } from "../_lib/chart";
import { svgSrc } from "../_lib/svg";
import { asNum, readTable } from "../_lib/table";

type Opt = { type: ChartType; title: string; data: string };

const def: ToolDef<null, string, Opt> = {
  id: "chart-maker",
  name: "Chart Maker",
  category: "Data",
  template: "generator",
  keywords: ["make a chart", "graph maker", "bar graph", "pie chart maker", "line graph", "chart for slides"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Type labels and numbers, get a clean chart: bars, line, area, pie, donut or dots, with several series side by side. One line per label, like 'Rent, 1200'; a first line of names ('Month, 2025, 2026') makes a legend. Copy or save the SVG for slides and documents.",
  options: {
    defaults: {
      type: "bar",
      title: "Monthly spend",
      data: "Item, Amount\nRent, 1200\nFood, 450\nTravel, 180\nFun, 120",
    },
    fields: [
      {
        key: "type",
        label: "Chart",
        type: "select",
        choices: [
          ["bar", "Bars"],
          ["hbar", "Sideways bars"],
          ["line", "Line"],
          ["area", "Area"],
          ["pie", "Pie"],
          ["donut", "Donut"],
          ["scatter", "Dots"],
        ],
      },
      { key: "title", label: "Title", type: "text" },
      { key: "data", label: "Data", type: "text", multiline: true, hint: "Label, value — one per line" },
    ],
  },
  async run(_, o) {
    const text = (typeof o.data === "string" ? o.data : "").trim();
    if (!text) throw new ToolError("Type some data: a label and a number on each line.");
    // A first line with no numbers is the header; otherwise the series is just "value".
    const t = readTable(text);
    const year = (v: string) => /^(19|20)\d\d$/.test(v.trim());
    // Years as series names ("Month, 2025, 2026") are a header too, unless the data is all years.
    const headed =
      t.head.slice(1).some((h) => asNum(h) === null) ||
      (t.head.slice(1).every(year) && t.rows.some((r) => r.slice(1).some((v) => v.trim() && !year(v))));
    const rows = headed ? t.rows : [t.head, ...t.rows];
    const names = headed
      ? t.head.slice(1).map((h) => h.trim())
      : t.head.slice(1).map((_, i) => (i ? `Series ${i + 1}` : "value"));
    const bad = rows.find((r) => r.slice(1).some((v) => v.trim() && asNum(v) === null));
    if (bad) throw new ToolError(`"${bad.join(", ")}": after the label, put numbers only.`);
    const series = names.map((name, i) => ({ name, values: rows.map((r) => asNum(r[i + 1] ?? "") ?? 0) }));
    if (!series.length) throw new ToolError("Each line needs a label and a number, like 'Rent, 1200'.");
    return chartSvg({
      type: o.type,
      title: o.title,
      labels: rows.map((r) => (r[0] ?? "").trim()),
      series: o.type === "pie" || o.type === "donut" ? series.slice(0, 1) : series,
    });
  },
  preview: (out) => (out ? [{ src: svgSrc(out), style: { background: "#ffffff" }, copy: out }] : []),
  examples: [
    {
      name: "monthly spend as bars",
      input: null,
      expect: (s) => s.includes(">Monthly spend<") && (s.match(/<rect x=/g) ?? []).length === 4 && s.includes(">Rent<"),
    },
    {
      name: "edge: two series make a legend",
      input: null,
      opts: { type: "line", title: "", data: "Month, 2025, 2026\nJan, 10, 12\nFeb, 14, 11" },
      expect: (s) => (s.match(/<path d="M/g) ?? []).length === 2 && s.includes(">2026<"),
    },
    {
      name: "edge: no header line",
      input: null,
      opts: { type: "donut", title: "", data: "Yes, 3\nNo, 1" },
      expect: (s) => s.includes("Yes · 75.0%"),
    },
    {
      name: "invalid: words where a number goes",
      input: null,
      opts: { type: "bar", title: "", data: "A, 1\nB, lots" },
      error: "numbers only",
    },
  ],
};
export default def;
