import { ToolError, type ToolDef } from "../../core/types";
import { asNum, col, compare, readTable, writeCsv } from "../_lib/table";

type Opt = { sort: string; order: "asc" | "desc"; filter: string };

type Cond = {
  c: number;
  op: "<=" | ">=" | "!=" | "=" | "<" | ">" | "contains" | "!contains" | "starts" | "ends" | "empty" | "!empty";
  v: string;
};

function parseCond(head: string[], line: string): Cond {
  const m = /^\s*(.+?)\s+(<=|>=|!=|=|<|>|!contains|contains|starts|ends|!empty|empty)\s*(.*)$/i.exec(line);
  if (!m)
    throw new ToolError(
      `Write a filter as column, test, value, like "age >= 18" or "city contains pune": "${line.trim()}".`,
    );
  return {
    c: col(head, m[1]!, "Filter"),
    op: m[2]!.toLowerCase() as Cond["op"],
    v: m[3]!.trim().replace(/^"(.*)"$/, "$1"),
  };
}

function test(cell: string, { op, v }: Cond): boolean {
  const a = cell.trim();
  const low = a.toLowerCase();
  const w = v.toLowerCase();
  switch (op) {
    case "contains":
      return low.includes(w);
    case "!contains":
      return !low.includes(w);
    case "starts":
      return low.startsWith(w);
    case "ends":
      return low.endsWith(w);
    case "empty":
      return !a;
    case "!empty":
      return !!a;
    case "=":
      return asNum(a) !== null && asNum(v) !== null ? asNum(a) === asNum(v) : low === w;
    case "!=":
      return asNum(a) !== null && asNum(v) !== null ? asNum(a) !== asNum(v) : low !== w;
    default: {
      if (!a) return false;
      const d = compare(a, v);
      return op === "<" ? d < 0 : op === "<=" ? d <= 0 : op === ">" ? d > 0 : d >= 0;
    }
  }
}

const def: ToolDef<string, string, Opt> = {
  id: "sort-and-filter-data",
  name: "Sort & Filter Data",
  category: "Data",
  template: "text",
  keywords: ["sort csv", "filter csv", "csv where", "filter rows", "sort by column", "csv query"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    'Keep the rows that pass every filter, then sort by a column. Filters read like "age >= 18", "city contains pune", "email !empty". Numbers compare as numbers, text in natural order.',
  options: {
    defaults: { sort: "", order: "asc", filter: "" },
    fields: [
      {
        key: "filter",
        label: "Filters, one per line (all must pass)",
        type: "text",
        multiline: true,
        placeholder: "age >= 18\ncity contains pune",
      },
      { key: "sort", label: "Sort by", type: "text", placeholder: "column name or number" },
      {
        key: "order",
        label: "Order",
        type: "segmented",
        choices: [
          ["asc", "A → Z, 1 → 9"],
          ["desc", "Z → A, 9 → 1"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const conds = String(o.filter ?? "")
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => parseCond(head, l));
    let out = rows.filter((r) => conds.every((c) => test(r[c.c] ?? "", c)));
    if (String(o.sort ?? "").trim()) {
      const c = col(head, o.sort, "Sort by");
      const sign = o.order === "desc" ? -1 : 1;
      out = out
        .map((r, i) => [r, i] as const)
        .sort((a, b) => sign * compare(a[0][c] ?? "", b[0][c] ?? "") || a[1] - b[1])
        .map(([r]) => r);
    }
    return writeCsv([head, ...out]);
  },
  examples: [
    {
      name: "filter and sort",
      input: "name,age,city\nAna,34,Pune\nRavi,17,Pune\nMia,28,Goa\nLeo,41,pune",
      opts: { filter: "age >= 18\ncity = pune", sort: "age", order: "desc" },
      expect: "name,age,city\nLeo,41,pune\nAna,34,Pune",
    },
    {
      name: "edge: natural order",
      input: "f\nitem 10\nitem 2\nitem 1",
      opts: { sort: "f" },
      expect: "f\nitem 1\nitem 2\nitem 10",
    },
    { name: "invalid: a filter without a test", input: "a\n1", opts: { filter: "a 5" }, error: "Write a filter" },
  ],
};
export default def;
