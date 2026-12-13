import type { ToolDef } from "../../core/types";
import sql from "../developer/sql-insert-generator";

type Opt = {
  table: string;
  dialect: "postgres" | "mysql" | "sqlite" | "sqlserver";
  batch: "one" | "rows";
  types: boolean;
};
const base = sql.options!;

const def: ToolDef<string, string, Opt> = {
  id: "csv-to-sql-insert",
  name: "CSV to SQL INSERT",
  category: "Data",
  template: "converter",
  keywords: ["csv to sql", "csv insert statements", "import csv to database", "csv to postgres", "csv to mysql"],
  io: { in: "csv", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turn a CSV into INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server, with names and text quoted the right way. Numbers, true/false and empty cells can become values and NULL.",
  options: {
    defaults: { table: "my_table", dialect: "postgres", batch: "one", types: true },
    fields: base.fields.filter((f) => f.key !== "data"),
  },
  async run(text, o, ctx) {
    if (!text.trim()) return "";
    return sql.run(null, { ...o, data: text }, ctx);
  },
  examples: [
    {
      name: "two rows",
      input: "id,name\n1,Ana\n2,O'Neil",
      expect: "INSERT INTO \"my_table\" (\"id\", \"name\") VALUES\n  (1, 'Ana'),\n  (2, 'O''Neil');",
    },
    {
      name: "edge: MySQL, one per row",
      input: "a\tb\nx\t",
      opts: { dialect: "mysql", batch: "rows", table: "t" },
      expect: "INSERT INTO `t` (`a`, `b`) VALUES ('x', NULL);",
    },
    { name: "invalid: no table name", input: "a\n1", opts: { table: " " }, error: "table name" },
  ],
};
export default def;
