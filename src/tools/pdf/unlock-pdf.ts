import { pdfTool } from "../_lib/pdftool";

type Opt = { password: string };

export default pdfTool<Opt>({
  id: "unlock-pdf",
  name: "Unlock PDF",
  keywords: ["unlock pdf", "remove pdf password", "decrypt pdf", "open locked pdf", "pdf password remover"],
  about:
    "Remove the password from a PDF you can open: type its password and get a copy that opens freely. PDFs that only stop printing or copying need no password. Nothing is guessed or cracked.",
  options: {
    defaults: { password: "" },
    fields: [
      { key: "password", label: "Password", type: "text", secret: true, hint: "Leave empty if it opens without one." },
    ],
  },
  op: (o) => ({ op: "unlock", password: o.password }),
  checks: [
    "RC4 and AES-256 files open with their user or owner password (engine golden locked_files_need_their_password)",
    "edge: a PDF that only limits printing unlocks with no password",
    "invalid: a wrong password says it isn't right; an open PDF says it isn't locked",
  ],
});
