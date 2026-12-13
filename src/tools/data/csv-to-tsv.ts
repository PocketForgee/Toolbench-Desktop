import type { ToolDef } from "../../core/types";
import { readTable } from "../_lib/table";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "csv-to-tsv",
  name: "CSV to TSV",
  category: "Data",
  template: "converter",
  keywords: ["csv to tsv", "comma to tab", "csv for spreadsheet paste", "tab separated values", "convert csv"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn CSV into tab-separated text that pastes straight into spreadsheet cells. Tabs and line breaks inside values become spaces, since TSV has no quoting.",
  async run(text) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    return [head, ...rows].map((r) => r.map((v) => v.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
  },
  examples: [
    { name: "quoted commas", input: 'name,city\nAna,"Pune, MH"', expect: "name\tcity\nAna\tPune, MH" },
    { name: "edge: line break in a value", input: 'a,b\n"one\ntwo",3', expect: "a\tb\none two\t3" },
    { name: "edge: semicolons in", input: "a;b\n1;2", expect: "a\tb\n1\t2" },
  ],
};
export default def;
