import { need, pdfTool } from "../_lib/pdftool";

type Opt = { password: string };

export default pdfTool<Opt>({
  id: "protect-pdf",
  name: "Protect PDF",
  keywords: ["password protect pdf", "encrypt pdf", "lock pdf", "secure pdf with password", "aes 256 pdf"],
  about:
    "Lock a PDF with a password, encrypted with AES-256. It can't be opened without the password, and it can't be recovered if you forget it.",
  options: { defaults: { password: "" }, fields: [{ key: "password", label: "Password", type: "text", secret: true }] },
  op: (o) => ({
    op: "protect",
    user: need(o.password, "a password"),
    allow: ["print", "copy", "edit", "comment", "forms"],
  }),
  checks: [
    "a locked file won't open without the password and opens with it (engine test passwords_round_trip)",
    "edge: every fixture locks and unlocks with its text intact (engine golden)",
    "invalid: an empty password asks for one",
  ],
});
