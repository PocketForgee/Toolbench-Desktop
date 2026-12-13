import type { ToolDef } from "../../core/types";
import sql from "../developer/sql-insert-generator";
import { parseJson } from "../_lib/jsonx";
import { writeCsv } from "../_lib/table";
import { records, toRows } from "./json-to-csv";

type Opt = {
  table: string;
  dialect: "postgres" | "mysql" | "sqlite" | "sqlserver";
  batch: "one" | "rows";
  types: boolean;
};

const def: ToolDef<string, string, Opt> = {
  id: "json-to-sql-insert",
  name: "JSON to SQL INSERT",
  category: "Data",
  template: "converter",
  keywords: ["json to sql", "json insert statements", "import json to database", "json to postgres", "json to mysql"],
  io: { in: "json", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn a JSON list of objects into INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server. Every key becomes a column; nested objects become columns like address.city, and null becomes NULL.",
  options: {
    defaults: { table: "my_table", dialect: "postgres", batch: "one", types: true },
    fields: sql.options!.fields.filter((f) => f.key !== "data"),
  },
  async run(text, o, ctx) {
    if (!text.trim()) return "";
    return sql.run(null, { ...o, data: writeCsv(toRows(records(parseJson(text)), "join")) }, ctx);
  },
  examples: [
    {
      name: "objects with a null",
      input: '[{"id":1,"name":"Ana","city":null},{"id":2,"name":"Ravi","city":"Pune"}]',
      expect: 'INSERT INTO "my_table" ("id", "name", "city") VALUES\n  (1, \'Ana\', NULL),\n  (2, \'Ravi\', \'Pune\');',
    },
    {
      name: "edge: SQLite, nested key",
      input: '{"a":{"b":true}}',
      opts: { dialect: "sqlite", table: "t" },
      expect: 'INSERT INTO "t" ("a.b") VALUES\n  (TRUE);',
    },
    { name: "invalid: not JSON", input: "[{", error: "isn't valid JSON" },
  ],
};
export default def;
