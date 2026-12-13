import { pdfTool } from "../_lib/pdftool";

type Opt = { owner: string; print: boolean; copy: boolean; edit: boolean; comment: boolean; forms: boolean };

export default pdfTool<Opt>({
  id: "restrict-pdf-permissions",
  name: "Restrict PDF Permissions",
  keywords: ["restrict pdf", "disable pdf printing", "prevent copying pdf", "pdf permissions", "no edit pdf"],
  about:
    "Let people open a PDF but limit what they do: printing, copying text, editing, comments, filling forms. Most readers obey these limits; they aren't a lock, so use Protect PDF for secrets.",
  options: {
    defaults: { owner: "", print: true, copy: false, edit: false, comment: false, forms: true },
    fields: [
      { key: "print", label: "Allow printing", type: "toggle" },
      { key: "copy", label: "Allow copying text", type: "toggle" },
      { key: "edit", label: "Allow changes", type: "toggle" },
      { key: "comment", label: "Allow comments", type: "toggle" },
      { key: "forms", label: "Allow filling forms", type: "toggle" },
      {
        key: "owner",
        label: "Password to lift the limits",
        type: "text",
        secret: true,
        hint: "Leave empty for a random one nobody knows.",
      },
    ],
  },
  op: (o) => ({
    op: "protect",
    user: "",
    owner: o.owner,
    allow: (["print", "copy", "edit", "comment", "forms"] as const).filter((k) => o[k]),
  }),
  checks: [
    "a print-only copy opens with no password and is marked encrypted (engine test passwords_round_trip)",
    "edge: Unlock PDF lifts the limits again without a password",
    "invalid: allowing everything with no password asks to switch something off",
  ],
});
