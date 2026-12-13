import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

const def: ToolDef<FileJob, FileResult> = {
  id: "office-metadata-remover",
  name: "Office Metadata Remover",
  category: "Files",
  template: "file",
  keywords: [
    "remove author",
    "document metadata",
    "docx properties",
    "anonymous document",
    "clean word file",
    "privacy",
  ],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Clears the hidden details Word, Excel, PowerPoint and LibreOffice store: author, last editor, company, manager, dates, editing time, template and custom properties, and names on comments and tracked changes. The content is untouched. It lists what it found.",
  file: {
    accept: [],
    exts: ["docx", "docm", "xlsx", "xlsm", "pptx", "pptm", "odt", "ods", "odp"],
    reject: "Not an Office file. Pick DOCX, XLSX, PPTX, ODT, ODS or ODP.",
    noun: ["document", "documents"],
    verb: ["Cleaning", "Clean"],
    hint: "Word, Excel, PowerPoint or OpenDocument files. Old .doc/.xls aren't supported.",
    hand: "cleaned on this phone",
  },
  run(input, _o, ctx) {
    return runJob("office-clean", input, {}, ctx.signal);
  },
  examples: [
    {
      name: "author, editor, dates, company and comment authors are cleared (engine test office_metadata_is_cleared)",
      input: { files: [] },
    },
    { name: "edge: page counts and the text stay (engine test)", input: { files: [] } },
    { name: "invalid: a text file isn't a document (engine test)", input: { files: [] } },
  ],
};
export default def;
