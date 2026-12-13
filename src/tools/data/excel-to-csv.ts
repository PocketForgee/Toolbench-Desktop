import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { sheet: string; delim: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "excel-to-csv",
  name: "Excel to CSV",
  category: "Data",
  template: "file",
  keywords: ["xlsx to csv", "xls to csv", "convert excel", "spreadsheet to csv", "ods to csv", "export sheet"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Turns Excel (.xlsx, .xls, .xlsm, .xlsb) and OpenDocument (.ods) sheets into CSV files, one per sheet. Dates come out as 2026-12-13, formulas as their last saved values.",
  file: {
    accept: [],
    exts: ["xlsx", "xlsm", "xls", "xlsb", "ods"],
    reject: "Not a spreadsheet. Pick XLSX, XLS or ODS.",
    noun: ["workbook", "workbooks"],
    verb: ["Converting", "Convert"],
    hint: "Excel or OpenOffice files. Every sheet becomes a CSV.",
    hand: "converted on this phone",
  },
  options: {
    defaults: { sheet: "", delim: "," },
    fields: [
      { key: "sheet", label: "Only this sheet (optional)", type: "text", placeholder: "Sheet1" },
      {
        key: "delim",
        label: "Separator",
        type: "segmented",
        choices: [
          [",", "Comma"],
          [";", "Semicolon"],
          ["\t", "Tab"],
        ],
      },
    ],
  },
  run(input, o, ctx) {
    return runJob("data", input, { op: "excelToCsv", sheet: o.sheet || null, delim: o.delim }, ctx.signal);
  },
  examples: [
    {
      name: "a sheet's text, numbers, TRUE/FALSE and zip codes with leading zeros survive (engine test xlsx_round_trip_keeps_types_and_text)",
      input: { files: [] },
    },
    { name: "edge: Excel dates become 2026-12-14 and times 09:30 (engine test excel_dates)", input: { files: [] } },
    { name: "invalid: a sheet name that isn't there is named in the error", input: { files: [] } },
  ],
};
export default def;
