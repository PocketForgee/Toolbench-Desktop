import { pdfTool } from "../_lib/pdftool";

type Opt = { pictures: boolean };

export default pdfTool<Opt>({
  id: "pdf-to-word",
  name: "PDF to Word",
  keywords: ["pdf to word", "pdf to docx", "convert pdf to editable word", "edit pdf in word", "pdf to doc"],
  about:
    "Turn a PDF into a Word document you can edit: headings, paragraphs, lists, tables and pictures come across. The page layout is approximate, not an exact copy.",
  out: "file[]",
  options: { defaults: { pictures: true }, fields: [{ key: "pictures", label: "Include pictures", type: "toggle" }] },
  op: (o) => ({ op: "word", pictures: o.pictures }),
  checks: [
    "a heading and a table come out as a Word heading and table (engine golden office_files_hold_the_content)",
    "edge: each PDF page starts a new Word page",
    "invalid: a scan says it has no text",
  ],
});
