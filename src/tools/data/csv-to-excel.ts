import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

const def: ToolDef<FileJob, FileResult> = {
  id: "csv-to-excel",
  name: "CSV to Excel",
  category: "Data",
  template: "file",
  keywords: ["csv to xlsx", "make excel", "convert csv", "tsv to excel", "spreadsheet", "open csv in excel"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Makes one .xlsx from CSV or TSV files, a sheet each, with a bold frozen header, filter buttons and sized columns. Numbers become numbers, but codes with leading zeros (zip, phone) stay as typed. Any separator or encoding is read.",
  file: {
    accept: [],
    exts: ["csv", "tsv", "txt", "json"],
    reject: "Not a table. Pick CSV, TSV or JSON.",
    noun: ["table", "tables"],
    verb: ["Building", "Make .xlsx"],
    hint: "One or more CSV/TSV files: each becomes a sheet.",
    hand: "built on this phone",
    many: true,
    ordered: true,
  },
  run(input, _o, ctx) {
    return runJob("data", input, { op: "toExcel", name: null }, ctx.signal);
  },
  examples: [
    {
      name: "CSV → .xlsx → CSV gives the same cells (engine test xlsx_round_trip_keeps_types_and_text)",
      input: { files: [] },
    },
    {
      name: "edge: Latin-1 and UTF-16 files are read right (engine test encodings_and_separators)",
      input: { files: [] },
    },
    { name: "invalid: over 1,048,576 rows is refused with the limit named", input: { files: [] } },
  ],
};
export default def;
