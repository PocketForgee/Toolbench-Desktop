import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { query: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "sqlite-viewer",
  name: "SQLite Viewer",
  category: "Data",
  template: "file",
  keywords: ["sqlite", "db file", "open database", ".db viewer", "sql browser", "app database"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Opens a SQLite database (.db, .sqlite) read-only: lists its tables and views with row counts and columns, and runs SELECT queries, saving the rows as CSV. The file is never changed.",
  file: {
    accept: [],
    exts: ["db", "sqlite", "sqlite3", "db3"],
    reject: "Not a database. Pick a .db or .sqlite file.",
    noun: ["database", "databases"],
    verb: ["Reading", "Open"],
    hint: "One SQLite file. Run with no query to see the tables.",
    hand: "read on this phone",
  },
  options: {
    defaults: { query: "" },
    fields: [
      {
        key: "query",
        label: "Query (optional)",
        type: "text",
        multiline: true,
        placeholder: "SELECT * FROM people LIMIT 50",
      },
    ],
  },
  async run(input, o, ctx) {
    if (input.files.length !== 1) throw new ToolError("Pick one database.");
    const q = (typeof o.query === "string" ? o.query : "").trim();
    const r = await runJob("data", input, { op: "sqlite", query: q || null }, ctx.signal);
    if (q) return r;
    const { summary } = JSON.parse(r.text ?? "{}") as { summary: string };
    return { ...r, text: summary };
  },
  examples: [
    {
      name: "tables listed with rows and columns, then a SELECT (engine test sqlite_lists_and_queries_read_only)",
      input: { files: [] },
    },
    { name: "edge: DROP TABLE is refused", input: { files: [] } },
    { name: "invalid: a file that isn't SQLite (engine test)", input: { files: [] } },
  ],
};
export default def;
