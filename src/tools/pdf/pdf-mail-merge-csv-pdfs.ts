import { pdfTool } from "../_lib/pdftool";

type Opt = { name: string; one: boolean; keep: boolean };

export default pdfTool<Opt>({
  id: "pdf-mail-merge-csv-pdfs",
  name: "PDF Mail Merge (CSV → PDFs)",
  keywords: [
    "pdf mail merge",
    "fill pdf form from csv",
    "bulk fill pdf forms",
    "csv to pdf certificates",
    "one pdf per row",
  ],
  about:
    "Fill a PDF form once for every row of a spreadsheet. Pick the form and a CSV whose column headings match the form's field names; each row becomes its own PDF, named from the column you choose, or one PDF with every copy.",
  out: "pdf[]",
  file: {
    many: true,
    accept: ["application/pdf", "text/csv", "text/plain", "text/tab-separated-values"],
    exts: ["pdf", "csv", "tsv", "txt"],
    reject: "Pick a PDF form and a CSV file.",
    noun: ["file", "files"],
    hint: "A PDF form and a CSV with one row per copy. Column headings = field names.",
  },
  options: {
    defaults: { name: "", one: false, keep: false },
    fields: [
      {
        key: "name",
        label: "Name each file from column",
        type: "text",
        placeholder: "e.g. Name",
        hint: "Empty uses the first column.",
      },
      { key: "one", label: "One PDF with every copy", type: "toggle" },
      {
        key: "keep",
        label: "Keep the fields editable",
        type: "toggle",
        hint: "Off flattens each copy so the answers can't be changed.",
      },
    ],
  },
  op: (o) => ({ op: "mailMerge", name: o.name.trim(), oneFile: o.one, keepForm: o.keep }),
  checks: [
    "two CSV rows make Asha Rao.pdf and Ravi- Jr.pdf, each with its own name in the field (engine golden drawing_arranging_finding_and_mail_merge)",
    "edge: one-file mode gives a single PDF with a page per row",
    "invalid: a CSV with no PDF form says to pick the form",
  ],
});
