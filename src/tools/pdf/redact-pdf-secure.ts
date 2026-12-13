import { pdfTool } from "../_lib/pdftool";

type Opt = { terms: string; emails: boolean; phones: boolean; numbers: boolean; matchCase: boolean; clean: boolean };

export default pdfTool<Opt>({
  id: "redact-pdf-secure",
  name: "Redact PDF (secure)",
  keywords: [
    "redact pdf",
    "black out text in pdf",
    "remove sensitive info pdf",
    "hide names in pdf",
    "secure redaction",
  ],
  about:
    "Black out names, numbers, emails and phone numbers in a PDF so they're gone for good, not just covered. Pages with a match become pictures, so nobody can copy the hidden text out; other pages stay as they were.",
  options: {
    defaults: { terms: "", emails: false, phones: false, numbers: false, matchCase: false, clean: true },
    fields: [
      {
        key: "terms",
        label: "Words to black out",
        type: "text",
        multiline: true,
        placeholder: "One a line",
        hint: "Names, account numbers, anything: one a line.",
      },
      { key: "emails", label: "Email addresses", type: "toggle" },
      { key: "phones", label: "Phone numbers", type: "toggle" },
      { key: "numbers", label: "Long numbers (9+ digits)", type: "toggle", hint: "Account, card and ID numbers." },
      { key: "matchCase", label: "Match capitals exactly", type: "toggle" },
      { key: "clean", label: "Also remove author and hidden data", type: "toggle" },
    ],
  },
  op: (o) => ({
    op: "redact",
    terms: o.terms,
    emails: o.emails,
    phones: o.phones,
    numbers: o.numbers,
    case: o.matchCase,
    clean: o.clean,
  }),
  checks: [
    "a word on page 2 is gone from every page's text after redaction (engine golden marks_across_files_and_secure_redaction)",
    "edge: a match across two lines gets a box on each line",
    "invalid: nothing matching says nothing was redacted",
  ],
});
