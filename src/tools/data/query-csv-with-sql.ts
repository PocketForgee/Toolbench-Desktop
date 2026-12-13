import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { query: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "query-csv-with-sql",
  name: "Query CSV with SQL",
  category: "Data",
  template: "file",
  keywords: ["sql on csv", "query csv", "select from csv", "sqlite csv", "group by csv", "join csv sql"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Runs a SQL query (SQLite) over CSV files: each file is a table named after it, like sales_2026 for 'Sales 2026.csv', with numbers stored as numbers. JOIN, GROUP BY and window functions work. The result shows here and saves as CSV.",
  file: {
    accept: [],
    exts: ["csv", "tsv", "txt"],
    reject: "Not a CSV. Pick CSV or TSV files.",
    noun: ["CSV", "CSVs"],
    verb: ["Querying", "Run query"],
    hint: "One or more CSV files; each becomes a table.",
    hand: "queried on this phone",
    many: true,
  },
  options: {
    defaults: { query: "" },
    fields: [
      {
        key: "query",
        label: "SQL",
        type: "text",
        multiline: true,
        placeholder: "SELECT region, sum(amount) FROM sales GROUP BY region",
        hint: "Run with no query to see the table names.",
      },
    ],
  },
  run(input, o, ctx) {
    if (!input.files.length) return Promise.reject(new ToolError("Pick a CSV file."));
    const q = (typeof o.query === "string" ? o.query : "").trim();
    // With no query, list the tables by asking SQLite for them.
    return runJob(
      "data",
      input,
      { op: "sql", query: q || "SELECT name AS \"table\" FROM sqlite_master WHERE type = 'table'" },
      ctx.signal,
    );
  },
  examples: [
    { name: "a JOIN and GROUP BY over two CSVs (engine test sql_over_two_csvs)", input: { files: [] } },
    { name: "edge: 'Sales 2026.csv' is the table sales_2026", input: { files: [] } },
    { name: "invalid: DELETE is refused; the data isn't changed (engine test)", input: { files: [] } },
  ],
};
export default def;
