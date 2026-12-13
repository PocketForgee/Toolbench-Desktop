import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { source: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "merge-csv-files",
  name: "Merge CSV Files",
  category: "Data",
  template: "file",
  keywords: ["combine csv", "append csv", "stack csv", "merge spreadsheets", "join csv files", "concatenate csv"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Stacks CSV files into one. Columns are matched by name, whatever their order or case, and a column only some files have is left blank for the others. Separators and encodings can differ.",
  file: {
    accept: [],
    exts: ["csv", "tsv", "txt"],
    reject: "Not a CSV. Pick CSV or TSV files.",
    noun: ["CSV", "CSVs"],
    verb: ["Merging", "Merge"],
    hint: "Two or more CSV files. Rows keep the order shown.",
    hand: "merged on this phone",
    many: true,
    ordered: true,
  },
  options: {
    defaults: { source: false },
    fields: [{ key: "source", label: "Add a column with the file name", type: "toggle" }],
  },
  run(input, o, ctx) {
    if (input.files.length < 2) return Promise.reject(new ToolError("Pick at least two CSV files."));
    return runJob("data", input, { op: "merge", source: Boolean(o.source), name: null }, ctx.signal);
  },
  examples: [
    {
      name: "'id,name' and 'Name;ID;city' merge into id,name,city (engine test merge_by_name_and_split)",
      input: { files: [] },
    },
    { name: "edge: a source-file column says where each row came from (engine test)", input: { files: [] } },
    { name: "invalid: one file", input: { files: [] }, error: "at least two" },
  ],
};
export default def;
