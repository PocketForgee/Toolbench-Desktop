import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { by: "rows" | "parts" | "column"; rows: number; parts: number; column: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "split-csv-file",
  name: "Split CSV File",
  category: "Data",
  template: "file",
  keywords: ["split csv", "chunk csv", "csv into parts", "break up csv", "csv by column", "large csv"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Cuts a CSV into smaller CSVs, each with the header: every N rows, into N equal parts, or one file per value of a column (one file per city, say).",
  file: {
    accept: [],
    exts: ["csv", "tsv", "txt"],
    reject: "Not a CSV. Pick a CSV or TSV file.",
    noun: ["CSV", "CSVs"],
    verb: ["Splitting", "Split"],
    hint: "One CSV file.",
    hand: "split on this phone",
  },
  options: {
    defaults: { by: "rows", rows: 1000, parts: 2, column: 1 },
    fields: [
      {
        key: "by",
        label: "Split",
        type: "segmented",
        choices: [
          ["rows", "Every N rows"],
          ["parts", "Into N parts"],
          ["column", "By a column"],
        ],
      },
      { key: "rows", label: "Rows per file", type: "number", min: 1, when: (o) => o.by === "rows" },
      { key: "parts", label: "Parts", type: "number", min: 2, max: 10000, when: (o) => o.by === "parts" },
      { key: "column", label: "Column number", type: "number", min: 1, when: (o) => o.by === "column" },
    ],
  },
  run(input, o, ctx) {
    if (input.files.length !== 1) return Promise.reject(new ToolError("Pick one CSV file."));
    const n = (v: unknown) => Math.max(1, Math.round(Number(v) || 1));
    const op =
      o.by === "column"
        ? { op: "split", by: n(o.column) - 1 }
        : o.by === "parts"
          ? { op: "split", parts: n(o.parts) }
          : { op: "split", rows: n(o.rows) };
    return runJob("data", input, op, ctx.signal);
  },
  examples: [
    {
      name: "5 rows into 2 parts: 3 and 2, each with the header (engine test merge_by_name_and_split)",
      input: { files: [] },
    },
    { name: "edge: by column puts x,1 and x,3 together (engine test)", input: { files: [] } },
    { name: "invalid: two files", input: { files: [] }, error: "one CSV" },
  ],
};
export default def;
