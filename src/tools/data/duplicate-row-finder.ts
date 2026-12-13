import type { ToolDef } from "../../core/types";
import { cols, readTable, writeCsv } from "../_lib/table";

type Opt = { by: string; mode: "show" | "remove" | "count"; loose: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "duplicate-row-finder",
  name: "Duplicate Row Finder",
  category: "Data",
  template: "text",
  keywords: ["find duplicate rows", "remove duplicates csv", "dedupe csv", "duplicate records", "unique rows"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Find rows that repeat, either whole rows or rows with the same value in chosen columns (like the same email). Show every repeated row with its row number, count the repeats, or keep only the first of each.",
  options: {
    defaults: { by: "", mode: "show", loose: true },
    fields: [
      { key: "by", label: "Compare columns", type: "text", placeholder: "email (blank: the whole row)" },
      {
        key: "mode",
        label: "Show",
        type: "segmented",
        choices: [
          ["show", "Repeated rows"],
          ["count", "Counts"],
          ["remove", "Without repeats"],
        ],
      },
      { key: "loose", label: "Ignore case and spaces", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const by = cols(head, o.by, "Compare columns");
    const pick = by.length ? by : head.map((_, i) => i);
    const norm = (v: string) => (o.loose ? v.trim().replace(/\s+/g, " ").toLowerCase() : v);
    const key = (r: string[]) => JSON.stringify(pick.map((i) => norm(r[i] ?? "")));
    const groups = new Map<string, number[]>();
    rows.forEach((r, i) => {
      const k = key(r);
      groups.set(k, [...(groups.get(k) ?? []), i]);
    });
    if (o.mode === "remove") return writeCsv([head, ...[...groups.values()].map((g) => rows[g[0]!]!)]);
    const dup = [...groups.values()].filter((g) => g.length > 1);
    if (o.mode === "count")
      return writeCsv([
        [...pick.map((i) => head[i]!), "times"],
        ...dup.map((g) => [...pick.map((i) => rows[g[0]!]![i] ?? ""), String(g.length)]),
      ]);
    return writeCsv([["row", ...head], ...dup.flatMap((g) => g.map((i) => [String(i + 2), ...rows[i]!]))]);
  },
  examples: [
    {
      name: "same email",
      input: "name,email\nAna,ana@x.co\nRavi,r@x.co\nAna L,ANA@x.co ",
      opts: { by: "email" },
      expect: 'row,name,email\n2,Ana,ana@x.co\n4,Ana L,"ANA@x.co "',
    },
    {
      name: "edge: keep the first of each",
      input: "a,b\n1,2\n1,2\n3,4",
      opts: { mode: "remove" },
      expect: "a,b\n1,2\n3,4",
    },
    { name: "edge: counts", input: "a\nx\ny\nx\nx", opts: { mode: "count" }, expect: "a,times\nx,3" },
  ],
};
export default def;
