import type { ToolDef } from "../../core/types";
import { parseCsv } from "../_lib/csv";
import { writeCsv } from "../_lib/table";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "tsv-to-csv",
  name: "TSV to CSV",
  category: "Data",
  template: "converter",
  keywords: ["tsv to csv", "tab separated to comma", "spreadsheet paste to csv", "tabs to commas", "convert tsv"],
  io: { in: "text", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Turn tab-separated text (what you get when you copy cells from a spreadsheet) into CSV, quoting values that hold commas or quotes.",
  async run(text) {
    return text.trim() ? writeCsv(parseCsv(text, "\t")) : "";
  },
  examples: [
    { name: "spreadsheet paste", input: "name\tcity\nAna\tPune, MH", expect: 'name,city\nAna,"Pune, MH"' },
    { name: "edge: quotes inside", input: 'a\tb\nsay "hi"\t2', expect: 'a,b\n"say ""hi""",2' },
    { name: "edge: one column", input: "x\n1\n2", expect: "x\n1\n2" },
  ],
};
export default def;
