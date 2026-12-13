import { ToolError, type ToolDef } from "../../core/types";
import { col, cols, readTable, writeCsv } from "../_lib/table";

type Opt = { other: string; key: string; otherKey: string; bring: string; join: "left" | "inner" | "missing" };

const def: ToolDef<string, string, Opt> = {
  id: "csv-join-vlookup",
  name: "CSV Join (VLOOKUP)",
  category: "Data",
  template: "text",
  keywords: ["vlookup", "join csv", "merge two csv by column", "lookup table", "xlookup", "match csv"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Look up each row's key in a second table and bring its columns across, like VLOOKUP. Keep every row (empty where there's no match), only matched rows, or only the rows with no match. Keys match ignoring case and spaces.",
  options: {
    defaults: { other: "", key: "1", otherKey: "", bring: "", join: "left" },
    fields: [
      { key: "other", label: "Lookup table", type: "text", multiline: true, placeholder: "Paste the second CSV" },
      { key: "key", label: "Key in this table", type: "text", placeholder: "id or email" },
      { key: "otherKey", label: "Key in the lookup table", type: "text", placeholder: "blank: same name" },
      { key: "bring", label: "Columns to bring", type: "text", placeholder: "blank: all" },
      {
        key: "join",
        label: "Rows",
        type: "segmented",
        choices: [
          ["left", "All"],
          ["inner", "Matched"],
          ["missing", "Not found"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim() || !String(o.other ?? "").trim()) return "";
    const a = readTable(text);
    const b = readTable(o.other);
    const ka = col(a.head, o.key, "Key in this table");
    const kb = col(b.head, String(o.otherKey ?? "").trim() || a.head[ka]!, "Key in the lookup table");
    const bring = String(o.bring ?? "").trim()
      ? cols(b.head, o.bring, "Columns to bring")
      : b.head.map((_, i) => i).filter((i) => i !== kb);
    if (!bring.length && o.join !== "missing") throw new ToolError("The lookup table has no other columns to bring.");
    const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    const index = new Map<string, string[]>();
    for (const r of b.rows) {
      const k = norm(r[kb] ?? "");
      if (k && !index.has(k)) index.set(k, r);
    }
    const out: string[][] = [o.join === "missing" ? a.head : [...a.head, ...bring.map((i) => b.head[i]!)]];
    for (const r of a.rows) {
      const hit = index.get(norm(r[ka] ?? ""));
      if (o.join === "missing") {
        if (!hit) out.push(r);
      } else if (hit || o.join === "left") out.push([...r, ...bring.map((i) => hit?.[i] ?? "")]);
    }
    return writeCsv(out);
  },
  examples: [
    {
      name: "bring prices across",
      input: "sku,qty\nA1,2\nb2,1\nC3,5",
      opts: { other: "SKU,price,name\na1,9.5,Pen\nB2,3,Ink", key: "sku" },
      expect: "sku,qty,price,name\nA1,2,9.5,Pen\nb2,1,3,Ink\nC3,5,,",
    },
    {
      name: "edge: only rows with no match",
      input: "id\n1\n2",
      opts: { other: "id,x\n2,y", join: "missing" },
      expect: "id\n1",
    },
    { name: "invalid: unknown key", input: "id\n1", opts: { other: "code,x\n1,y" }, error: 'no column "id"' },
  ],
};
export default def;
