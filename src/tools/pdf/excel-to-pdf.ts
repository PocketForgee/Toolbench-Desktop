import { PAPER_CHOICES, pdfTool } from "../_lib/pdftool";

type Opt = { page: string; landscape: boolean; size: number; margin: number };

export default pdfTool<Opt>({
  id: "excel-to-pdf",
  name: "Excel to PDF",
  keywords: ["excel to pdf", "xlsx to pdf", "spreadsheet to pdf", "convert excel sheet to pdf", "print excel as pdf"],
  about:
    "Turn each sheet of an Excel workbook (.xlsx) into a table in a PDF, with dates as dates. Formulas show their last saved results; charts and colours aren't included.",
  in: "file[]",
  file: {
    accept: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    exts: ["xlsx", "xlsm", "xltx"],
    reject: "Not an Excel (.xlsx) file.",
    noun: ["workbook", "workbooks"],
    hint: "Excel files (.xlsx). Old .xls files need saving as .xlsx first.",
  },
  options: {
    defaults: { page: "a4", landscape: true, size: 10.5, margin: 18 },
    fields: [
      { key: "page", label: "Paper", type: "select", choices: PAPER_CHOICES },
      { key: "landscape", label: "Landscape", type: "toggle" },
      { key: "size", label: "Text size", type: "number", min: 6, max: 24, step: 0.5, unit: "pt" },
      { key: "margin", label: "Margins", type: "number", min: 0, max: 60, unit: "mm" },
    ],
  },
  op: (o) => ({ op: "toPdf", from: "xlsx", page: o.page, landscape: o.landscape, size: o.size, margin: o.margin }),
  checks: [
    "both visible sheets come out, with 1200.5, 2026-12-01 and TRUE; a hidden sheet doesn't (engine golden documents_become_pdfs)",
    "edge: empty rows and columns before the table are left out",
    "invalid: a workbook with only empty sheets says so",
  ],
});
