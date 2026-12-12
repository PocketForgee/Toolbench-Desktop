import { ToolError, type ToolDef } from "../../core/types";
import { parseCsv } from "../_lib/csv";

type Dialect = "postgres" | "mysql" | "sqlite" | "sqlserver";
type Opt = { data: string; table: string; dialect: Dialect; batch: "one" | "rows"; types: boolean };

const ident = (name: string, d: Dialect) =>
  d === "mysql"
    ? `\`${name.replace(/`/g, "``")}\``
    : d === "sqlserver"
      ? `[${name.replace(/]/g, "]]")}]`
      : `"${name.replace(/"/g, '""')}"`;

function literal(v: string, d: Dialect, types: boolean): string {
  if (types) {
    if (v === "" || /^null$/i.test(v)) return "NULL";
    // Leading zeros (zip codes, phone numbers) stay text.
    if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(v)) return v;
    if (/^(true|false)$/i.test(v)) return d === "sqlserver" ? (/^t/i.test(v) ? "1" : "0") : v.toUpperCase();
  }
  // MySQL reads backslash as an escape inside strings by default.
  const body = (d === "mysql" ? v.replace(/\\/g, "\\\\") : v).replace(/'/g, "''");
  return `${d === "sqlserver" && /[\u0080-\uffff]/.test(v) ? "N" : ""}'${body}'`;
}

const def: ToolDef<null, string, Opt> = {
  id: "sql-insert-generator",
  name: "SQL INSERT Generator",
  category: "Developer",
  template: "generator",
  keywords: ["sql insert", "csv to sql", "insert statements", "seed data", "postgres insert", "mysql insert"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns a pasted table (CSV, or rows copied from a spreadsheet) into INSERT statements, with names and text quoted for PostgreSQL, MySQL, SQLite or SQL Server.",
  options: {
    defaults: {
      data: "id,name,email,active\n1,Ana Lima,ana@example.com,true\n2,Ravi O'Neil,,false",
      table: "users",
      dialect: "postgres",
      batch: "one",
      types: true,
    },
    fields: [
      {
        key: "data",
        label: "Rows",
        type: "text",
        multiline: true,
        hint: "First row is the column names. Comma, tab, semicolon or | separated",
      },
      { key: "table", label: "Table", type: "text", placeholder: "users or public.users" },
      {
        key: "dialect",
        label: "Database",
        type: "select",
        choices: [
          ["postgres", "PostgreSQL"],
          ["mysql", "MySQL / MariaDB"],
          ["sqlite", "SQLite"],
          ["sqlserver", "SQL Server"],
        ],
      },
      {
        key: "batch",
        label: "Statements",
        type: "segmented",
        choices: [
          ["one", "One INSERT, many rows"],
          ["rows", "One per row"],
        ],
      },
      { key: "types", label: "Numbers, true/false and empty cells as values", type: "toggle", hint: "Empty → NULL" },
    ],
  },
  async run(_, o) {
    const d: Dialect = ["postgres", "mysql", "sqlite", "sqlserver"].includes(o.dialect) ? o.dialect : "postgres";
    const table = typeof o.table === "string" ? o.table.trim() : "";
    if (!table) throw new ToolError("Enter the table name.");
    const rows = parseCsv(typeof o.data === "string" ? o.data : "");
    const head = rows.shift()?.map((h) => h.trim());
    if (!head) throw new ToolError("Paste the rows, with the column names first.");
    const blank = head.findIndex((h) => !h);
    if (blank >= 0) throw new ToolError(`Column ${blank + 1} has no name in the first row.`);
    if (!rows.length) throw new ToolError("Add at least one row under the column names.");
    rows.forEach((r, i) => {
      if (r.length !== head.length)
        throw new ToolError(
          `Row ${i + 2} has ${r.length} value${r.length === 1 ? "" : "s"}; the first row names ${head.length} columns.`,
        );
    });
    const into = `INSERT INTO ${table
      .split(".")
      .map((p) => ident(p.trim(), d))
      .join(".")} (${head.map((h) => ident(h, d)).join(", ")}) VALUES`;
    const tuple = (r: string[]) => `(${r.map((v) => literal(v, d, o.types !== false)).join(", ")})`;
    if (o.batch === "rows") return rows.map((r) => `${into} ${tuple(r)};`).join("\n");
    // SQL Server takes at most 1000 rows per VALUES list; the same cap keeps other statements readable.
    const out: string[] = [];
    for (let i = 0; i < rows.length; i += 1000)
      out.push(
        `${into}\n${rows
          .slice(i, i + 1000)
          .map((r) => `  ${tuple(r)}`)
          .join(",\n")};`,
      );
    return out.join("\n\n");
  },
  examples: [
    {
      name: "two users for PostgreSQL",
      input: null,
      expect:
        'INSERT INTO "users" ("id", "name", "email", "active") VALUES\n  (1, \'Ana Lima\', \'ana@example.com\', TRUE),\n  (2, \'Ravi O\'\'Neil\', NULL, FALSE);',
    },
    {
      name: "edge: SQL Server, spreadsheet tabs, unicode and zip codes",
      input: null,
      opts: { data: "city\tzip\tok\nSão Paulo\t01310\ttrue", table: "dbo.places", dialect: "sqlserver", batch: "rows" },
      expect: "INSERT INTO [dbo].[places] ([city], [zip], [ok]) VALUES (N'São Paulo', '01310', 1);",
    },
    {
      name: "edge: MySQL escapes backslashes, quoted commas",
      input: null,
      opts: { data: 'path,note\nC:\\temp,"a, b"', table: "files", dialect: "mysql", types: false },
      expect: "INSERT INTO `files` (`path`, `note`) VALUES\n  ('C:\\\\temp', 'a, b');",
    },
    { name: "invalid: a short row", input: null, opts: { data: "a,b\n1" }, error: "Row 2 has 1 value;" },
  ],
};
export default def;
