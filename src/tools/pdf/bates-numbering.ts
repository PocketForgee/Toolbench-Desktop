import { pdfTool } from "../_lib/pdftool";

type Opt = { prefix: string; suffix: string; start: number; digits: number; at: string; size: number };

export default pdfTool<Opt>({
  id: "bates-numbering",
  name: "Bates Numbering",
  keywords: [
    "bates numbering",
    "bates stamp pdf",
    "legal page numbering",
    "number documents for discovery",
    "sequential page ids pdf",
  ],
  about:
    "Give every page of a set of PDFs its own number, running on from one file to the next, like ABC000001. The usual way to label documents for a legal case.",
  file: { ordered: true, hint: "PDFs in the order they get numbered." },
  options: {
    defaults: { prefix: "ABC", suffix: "", start: 1, digits: 6, at: "br", size: 9 },
    fields: [
      { key: "prefix", label: "Before the number", type: "text", placeholder: "ABC" },
      { key: "start", label: "First number", type: "number", min: 0, max: 999999999 },
      { key: "digits", label: "Digits", type: "number", min: 1, max: 12 },
      { key: "suffix", label: "After the number", type: "text" },
      {
        key: "at",
        label: "Where",
        type: "select",
        choices: [
          ["tl", "Top left"],
          ["tc", "Top middle"],
          ["tr", "Top right"],
          ["c", "Middle"],
          ["bl", "Bottom left"],
          ["bc", "Bottom middle"],
          ["br", "Bottom right"],
        ],
      },
      { key: "size", label: "Size", type: "number", min: 6, max: 36, unit: "pt" },
    ],
  },
  op: (o) => ({
    op: "bates",
    prefix: o.prefix,
    suffix: o.suffix,
    start: o.start,
    digits: o.digits,
    at: o.at,
    size: o.size,
  }),
  checks: [
    "two files run ABC000001-ABC000006 then ABC000007 (engine golden marks_across_files_and_secure_redaction)",
    "edge: the numbers keep their zeros",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
