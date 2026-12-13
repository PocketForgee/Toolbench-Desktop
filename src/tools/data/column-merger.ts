import { ToolError, type ToolDef } from "../../core/types";
import { cols, readTable, writeCsv } from "../_lib/table";

type Opt = { columns: string; joiner: string; name: string; keep: boolean; skipEmpty: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "column-merger",
  name: "Column Merger",
  category: "Data",
  template: "text",
  keywords: [
    "merge columns",
    "combine columns csv",
    "concatenate columns",
    "join first last name",
    "full address column",
  ],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Join two or more columns into one, like first and last name into a full name or street, city and postcode into one address. Empty cells can be skipped so you don't get double separators.",
  options: {
    defaults: { columns: "1, 2", joiner: " ", name: "", keep: false, skipEmpty: true },
    fields: [
      { key: "columns", label: "Columns, in order", type: "text", placeholder: "first, last" },
      { key: "joiner", label: "Join with", type: "text", placeholder: "space, comma, -" },
      { key: "name", label: "New column name", type: "text", placeholder: "full name" },
      { key: "keep", label: "Keep the original columns", type: "toggle" },
      { key: "skipEmpty", label: "Skip empty cells", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const picked = cols(head, o.columns);
    if (picked.length < 2) throw new ToolError("Name at least two columns to merge.");
    const name = String(o.name ?? "").trim() || picked.map((i) => head[i]).join(" ");
    const at = Math.min(...picked);
    const gone = new Set(o.keep ? [] : picked);
    const build = (r: string[], merged: string) => {
      const out: string[] = [];
      r.forEach((v, i) => {
        if (i === at && !o.keep) out.push(merged);
        if (!gone.has(i)) out.push(v);
      });
      if (o.keep) out.push(merged);
      return out;
    };
    const join = (r: string[]) => {
      const vals = picked.map((i) => (r[i] ?? "").trim());
      return (o.skipEmpty ? vals.filter(Boolean) : vals).join(String(o.joiner ?? ""));
    };
    return writeCsv([build(head, name), ...rows.map((r) => build(r, join(r)))]);
  },
  examples: [
    {
      name: "first and last",
      input: "first,last,age\nAna,Lima,34\nRavi,,28",
      opts: { columns: "first, last", name: "name" },
      expect: "name,age\nAna Lima,34\nRavi,28",
    },
    {
      name: "edge: kept, comma joiner, added at the end",
      input: "city,zip\nPune,411001",
      opts: { columns: "1,2", joiner: ", ", keep: true, name: "addr" },
      expect: 'city,zip,addr\nPune,411001,"Pune, 411001"',
    },
    { name: "invalid: one column", input: "a,b\n1,2", opts: { columns: "a" }, error: "at least two" },
  ],
};
export default def;
