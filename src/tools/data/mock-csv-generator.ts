import type { ToolDef } from "../../core/types";
import { MOCK_TYPES, mockRows } from "../developer/mock-json-generator";
import { int } from "../_lib/random";
import { writeCsv } from "../_lib/table";

type Opt = { fields: string; count: number; delim: "," | ";" | "\t" };

/** Records as CSV text: lists joined with "; ", missing as empty. */
export function rowsToCsv(rows: Record<string, unknown>[], delim = ","): string {
  const head = rows.length ? Object.keys(rows[0]!) : [];
  const show = (v: unknown) => (Array.isArray(v) ? v.join("; ") : v === null || v === undefined ? "" : String(v));
  return writeCsv([head, ...rows.map((r) => head.map((h) => show(r[h])))], delim);
}

const def: ToolDef<null, string, Opt> = {
  id: "mock-csv-generator",
  name: "Mock CSV Generator",
  category: "Data",
  template: "generator",
  keywords: ["mock csv", "fake csv data", "sample csv", "test data csv", "dummy spreadsheet", "random csv"],
  io: { in: "none", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "A CSV of realistic fake rows to test an import or a spreadsheet. List the columns; types are guessed from the names (email, phone, price, date…) or set with name:type. Emails and phones use addresses reserved for examples.",
  save: { name: "mock-data.csv", mime: "text/csv" },
  options: {
    defaults: { fields: "id, name, email, city, price, created_at", count: 20, delim: "," },
    fields: [
      {
        key: "fields",
        label: "Columns",
        type: "text",
        placeholder: "id, name, email, qty",
        hint: "Types: " + MOCK_TYPES.join(", "),
      },
      { key: "count", label: "Rows", type: "number", min: 1, max: 10_000 },
      {
        key: "delim",
        label: "Separator",
        type: "segmented",
        choices: [
          [",", "Comma"],
          [";", "Semicolon"],
          ["\t", "Tab"],
        ],
      },
    ],
  },
  async run(_, o) {
    return rowsToCsv(
      mockRows(o.fields, int(o.count, 1, 10_000, 20)),
      [",", ";", "\t"].includes(o.delim) ? o.delim : ",",
    );
  },
  examples: [
    {
      name: "default columns",
      input: null,
      expect: (s) => {
        const lines = s.split("\n");
        return lines.length === 21 && lines[0] === "id,name,email,city,price,created_at" && lines[1]!.startsWith("1,");
      },
    },
    {
      name: "edge: tabs and typed columns",
      input: null,
      opts: { fields: "sku:uuid, ok:bool", count: 2, delim: "\t" },
      expect: (s) => /^sku\tok\n[0-9a-f-]{36}\t(true|false)\n/.test(s),
    },
    { name: "invalid: unknown type", input: null, opts: { fields: "x:nope" }, error: "isn't a type" },
  ],
};
export default def;
