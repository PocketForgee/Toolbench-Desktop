import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { sheet: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "excel-json",
  name: "Excel ↔ JSON",
  category: "Data",
  template: "file",
  keywords: ["excel to json", "json to excel", "xlsx json", "spreadsheet json", "convert sheet", "api data to excel"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Excel or ODS in: each sheet becomes a JSON list of row objects keyed by the header, with numbers and TRUE/FALSE typed. JSON in: a list of objects becomes a sheet, nested fields as columns like address.city.",
  file: {
    accept: [],
    exts: ["xlsx", "xlsm", "xls", "xlsb", "ods", "json"],
    reject: "Pick a spreadsheet (XLSX, XLS, ODS) or a .json file.",
    noun: ["file", "files"],
    verb: ["Converting", "Convert"],
    hint: "A spreadsheet to get JSON, or JSON to get a spreadsheet.",
    hand: "converted on this phone",
  },
  options: { defaults: { sheet: "" }, fields: [{ key: "sheet", label: "Only this sheet (optional)", type: "text" }] },
  run(input, o, ctx) {
    const json = input.files.filter((f) => /\.json$/i.test(f.name));
    if (json.length && json.length !== input.files.length)
      return Promise.reject(new ToolError("Pick spreadsheets or JSON files, not both at once."));
    return json.length
      ? runJob("data", input, { op: "toExcel", name: null }, ctx.signal)
      : runJob("data", input, { op: "excelToJson", sheet: o.sheet || null }, ctx.signal);
  },
  examples: [
    {
      name: "rows become objects with typed numbers and booleans (engine test xlsx_round_trip_keeps_types_and_text)",
      input: { files: [] },
    },
    { name: "edge: '01310' stays a string, not 1310", input: { files: [] } },
    { name: "invalid: JSON that isn't a list of objects is refused", input: { files: [] } },
  ],
};
export default def;
