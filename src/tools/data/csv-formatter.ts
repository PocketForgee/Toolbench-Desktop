import type { ToolDef } from "../../core/types";
import { aligned, readTable, writeCsv } from "../_lib/table";

type Opt = { style: "aligned" | "minimal" | "quoted" | "markdown" };

const def: ToolDef<string, string, Opt> = {
  id: "csv-formatter",
  name: "CSV Formatter",
  category: "Data",
  template: "text",
  keywords: ["format csv", "pretty csv", "align csv columns", "csv to table", "quote csv", "csv to markdown"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Lay a CSV out to read or to share: columns lined up with spaces, a Markdown table, every value in quotes, or the smallest valid CSV with quotes only where needed.",
  options: {
    defaults: { style: "aligned" },
    fields: [
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["aligned", "Aligned"],
          ["markdown", "Markdown"],
          ["quoted", "All quoted"],
          ["minimal", "Minimal"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const all = [head, ...rows];
    if (o.style === "aligned") return aligned(all);
    if (o.style === "quoted") return writeCsv(all, ",", true);
    if (o.style === "minimal") return writeCsv(all);
    const md = (r: string[]) =>
      `| ${head.map((_, i) => (r[i] ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ")).join(" | ")} |`;
    return [md(head), `| ${head.map(() => "---").join(" | ")} |`, ...rows.map(md)].join("\n");
  },
  examples: [
    { name: "aligned", input: "item,qty\npen,12\nnotebook,3", expect: "item      qty\npen        12\nnotebook    3" },
    {
      name: "edge: markdown escapes pipes",
      input: "a\tb\nx|y\t1",
      opts: { style: "markdown" },
      expect: "| a | b |\n| --- | --- |\n| x\\|y | 1 |",
    },
    {
      name: "edge: all quoted",
      input: 'a,b\n"say ""hi""",2',
      opts: { style: "quoted" },
      expect: '"a","b"\n"say ""hi""","2"',
    },
  ],
};
export default def;
