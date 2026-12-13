import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-table-to-csv",
  name: "PDF Table to CSV",
  keywords: ["pdf table to csv", "extract table from pdf", "pdf to csv", "copy pdf table", "pdf data to spreadsheet"],
  about:
    "Pull tables out of a PDF as CSV files, one per table, ready for Excel or Sheets. Works on PDFs with real text, where the columns line up.",
  out: "file[]",
  op: () => ({ op: "tables" }),
  checks: [
    "a 3-row table reads back exactly as Region,Sales / North,1,200 quoted / South,980 (engine golden office_files_hold_the_content)",
    "edge: a cell with a comma is quoted",
    "invalid: a PDF without tables says so",
  ],
});
