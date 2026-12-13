import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "flatten-pdf-form",
  name: "Flatten PDF Form",
  keywords: ["flatten pdf", "flatten pdf form", "lock form answers", "make pdf form uneditable", "burn in annotations"],
  about:
    "Turn a filled-in form, and any notes or stamps, into part of the page: it looks the same in every app and can't be changed.",
  op: () => ({ op: "flatten" }),
  checks: [
    "the typed name 'Asha Rao' stays on the page and the form is gone (engine golden exports_find_what_is_in_the_pages)",
    "edge: links stay clickable",
    "invalid: a PDF with no form or marks says there's nothing to flatten",
  ],
});
