import { need, pdfTool } from "../_lib/pdftool";

type Opt = { current: string; next: string };

export default pdfTool<Opt>({
  id: "change-pdf-password",
  name: "Change PDF Password",
  keywords: ["change pdf password", "new pdf password", "update pdf password", "reset pdf password", "rekey pdf"],
  about:
    "Swap a PDF's password for a new one: type the current password and the new one. The copy is encrypted with AES-256.",
  options: {
    defaults: { current: "", next: "" },
    fields: [
      { key: "current", label: "Current password", type: "text", secret: true },
      { key: "next", label: "New password", type: "text", secret: true },
    ],
  },
  op: (o) => ({
    op: "protect",
    password: o.current,
    user: need(o.next, "the new password"),
    allow: ["print", "copy", "edit", "comment", "forms"],
  }),
  checks: [
    "the old password stops working and the new one opens it (engine test passwords_round_trip)",
    "edge: an RC4 file comes out as AES-256",
    "invalid: a wrong current password says it isn't right",
  ],
});
