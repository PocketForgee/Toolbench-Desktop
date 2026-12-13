import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-to-excel-tables",
  name: "PDF to Excel (tables)",
  keywords: [
    "pdf to excel",
    "pdf table to xlsx",
    "convert pdf to spreadsheet",
    "pdf to excel converter",
    "extract pdf tables excel",
  ],
  about:
    "Pull tables out of a PDF into an Excel workbook, one sheet per table, with numbers kept as numbers you can add up.",
  out: "file[]",
  op: () => ({ op: "tables", excel: true }),
  checks: [
    "'1,200' lands in Excel as the number 1200 (engine golden office_files_hold_the_content)",
    "edge: the header row is bold",
    "invalid: a PDF without tables says so",
  ],
});
