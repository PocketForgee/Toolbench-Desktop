import type { ToolDef } from "../../core/types";
import { syntaxError } from "../_lib/prettier";

type Opt = { dialect: string; keywords: "upper" | "lower" | "preserve"; indent: "2" | "4" | "tab" };

const DIALECTS: [string, string][] = [
  ["sql", "Standard SQL"],
  ["postgresql", "PostgreSQL"],
  ["mysql", "MySQL"],
  ["mariadb", "MariaDB"],
  ["sqlite", "SQLite"],
  ["transactsql", "SQL Server"],
  ["plsql", "Oracle PL/SQL"],
  ["bigquery", "BigQuery"],
];

export async function formatSql(text: string, o: Partial<Opt>) {
  const lib = await import("sql-formatter");
  const dialect = DIALECTS.some(([d]) => d === o.dialect) ? (o.dialect as keyof typeof lib) : "sql";
  try {
    return lib.formatDialect(text, {
      dialect: lib[dialect] as Parameters<typeof lib.formatDialect>[1]["dialect"],
      keywordCase: o.keywords === "lower" || o.keywords === "preserve" ? o.keywords : "upper",
      useTabs: o.indent === "tab",
      tabWidth: o.indent === "4" ? 4 : 2,
    });
  } catch (e) {
    throw syntaxError(e);
  }
}

const def: ToolDef<string, string, Opt> = {
  id: "sql-formatter",
  name: "SQL Formatter",
  category: "Developer",
  template: "text",
  keywords: ["sql", "format", "beautify", "pretty print", "query", "postgres", "mysql", "indent"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Lays out SQL queries with one clause per line, in eight dialects.",
  options: {
    defaults: { dialect: "sql", keywords: "upper", indent: "2" },
    fields: [
      { key: "dialect", label: "Dialect", type: "select", choices: DIALECTS },
      {
        key: "keywords",
        label: "Keywords",
        type: "segmented",
        choices: [
          ["upper", "UPPER"],
          ["lower", "lower"],
          ["preserve", "As typed"],
        ],
      },
      {
        key: "indent",
        label: "Indent",
        type: "segmented",
        choices: [
          ["2", "2 spaces"],
          ["4", "4 spaces"],
          ["tab", "Tab"],
        ],
      },
    ],
  },
  async run(text, o) {
    return text.trim() ? formatSql(text, o) : "";
  },
  examples: [
    {
      name: "a join",
      input: "select a.id, b.name from users a join teams b on b.id = a.team_id where a.active = 1 order by b.name",
      expect:
        "SELECT\n  a.id,\n  b.name\nFROM\n  users a\n  JOIN teams b ON b.id = a.team_id\nWHERE\n  a.active = 1\nORDER BY\n  b.name",
    },
    {
      name: "edge: PostgreSQL casts, lower case",
      input: "SELECT x::int FROM t",
      opts: { dialect: "postgresql", keywords: "lower" },
      expect: "select\n  x::int\nfrom\n  t",
    },
    { name: "invalid: unclosed string", input: "SELECT 'abc FROM t", error: "Line 1" },
  ],
};
export default def;
