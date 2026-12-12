import { ToolError, type ToolDef } from "../../core/types";
import { parseCsv, sniff } from "../_lib/csv";
import { graphemeCount } from "../_lib/social";

type Opt = { data: string; align: "auto" | "left" | "center" | "right"; header: boolean; pad: boolean };

const NUM = /^[-+]?[$€£₹¥]?\d[\d,]*(\.\d+)?%?$/;
const SEP = /^:?-+:?$/;

const def: ToolDef<null, string, Opt> = {
  id: "markdown-table-generator",
  name: "Markdown Table Generator",
  category: "Developer",
  template: "generator",
  keywords: ["markdown table", "csv to markdown", "github table", "readme table", "excel to markdown", "gfm table"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns rows pasted from a spreadsheet, CSV or a messy Markdown table into a tidy GitHub-flavoured table, with columns lined up and numbers right-aligned.",
  options: {
    defaults: {
      data: "Plan,Price,Users\nFree,$0,1\nTeam,$12,10\nBusiness,$40,Unlimited",
      align: "auto",
      header: true,
      pad: true,
    },
    fields: [
      {
        key: "data",
        label: "Rows",
        type: "text",
        multiline: true,
        hint: "Paste from Excel or Sheets, or type CSV",
      },
      {
        key: "align",
        label: "Align",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["left", "Left"],
          ["center", "Center"],
          ["right", "Right"],
        ],
      },
      { key: "header", label: "First row is the header", type: "toggle" },
      { key: "pad", label: "Line up columns in the text", type: "toggle" },
    ],
  },
  async run(_, o) {
    const text = typeof o.data === "string" ? o.data : "";
    const pipe = sniff(text) === "|";
    let rows = parseCsv(text)
      .map((r) => r.map((c) => c.trim()))
      .filter((r) => r.some(Boolean));
    if (pipe) {
      // "| a | b |" has empty edge cells; the old --- row is rebuilt below.
      rows = rows
        .map((r) => (r.length > 1 && r[0] === "" && r.at(-1) === "" ? r.slice(1, -1) : r))
        .filter((r) => !r.every((c) => SEP.test(c)));
    }
    if (!rows.length) throw new ToolError("Paste some rows to turn into a table.");
    const cols = Math.max(...rows.map((r) => r.length));
    const cell = (c: string) => c.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
    const grid = rows.map((r) => Array.from({ length: cols }, (_, i) => cell(r[i] ?? "")));
    const head = o.header === false ? grid[0]!.map((_, i) => `Column ${i + 1}`) : grid.shift()!;
    const align = head.map((_, i) => {
      if (o.align !== "auto") return ["left", "center", "right"].includes(o.align) ? o.align : "left";
      const vals = grid.map((r) => r[i]!).filter(Boolean);
      return vals.length && vals.every((v) => NUM.test(v)) ? "right" : "left";
    });
    // shortcut: widths count graphemes, so CJK and emoji columns can sit a little off; the table still renders right.
    const width = head.map((h, i) =>
      o.pad === false ? 0 : Math.max(3, graphemeCount(h), ...grid.map((r) => graphemeCount(r[i]!))),
    );
    const fit = (c: string, i: number) => {
      const gap = Math.max(0, width[i]! - graphemeCount(c));
      if (align[i] === "right") return " ".repeat(gap) + c;
      if (align[i] === "center") return " ".repeat(gap >> 1) + c + " ".repeat(gap - (gap >> 1));
      return c + " ".repeat(gap);
    };
    const line = (r: string[]) => `| ${r.map(fit).join(" | ")} |`;
    const rule = align.map((a, i) => {
      const n = Math.max(3, width[i]!);
      return a === "center"
        ? `:${"-".repeat(n - 2)}:`
        : a === "right"
          ? `${"-".repeat(n - 1)}:`
          : a === "left" && o.align === "left"
            ? `:${"-".repeat(n - 1)}`
            : "-".repeat(n);
    });
    return [line(head), `| ${rule.join(" | ")} |`, ...grid.map(line)].join("\n");
  },
  examples: [
    {
      name: "a price list",
      input: null,
      expect:
        "| Plan     | Price | Users     |\n| -------- | ----: | --------- |\n| Free     |    $0 | 1         |\n| Team     |   $12 | 10        |\n| Business |   $40 | Unlimited |",
    },
    {
      name: "edge: spreadsheet tabs, numbers right, a pipe in a cell",
      input: null,
      opts: { data: "Item\tQty\nA|B\t3\nC\t12" },
      expect: "| Item | Qty |\n| ---- | --: |\n| A\\|B |   3 |\n| C    |  12 |",
    },
    {
      name: "edge: tidies a messy markdown table, no padding",
      input: null,
      opts: { data: "|a|b|\n|---|:-:|\n|1|x|", pad: false, align: "center" },
      expect: "| a | b |\n| :-: | :-: |\n| 1 | x |",
    },
    { name: "invalid: nothing pasted", input: null, opts: { data: "  \n" }, error: "Paste some rows" },
  ],
};
export default def;
