import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "repair-pdf",
  name: "Repair PDF",
  keywords: ["repair pdf", "fix corrupted pdf", "pdf won't open", "recover damaged pdf", "rebuild pdf"],
  about:
    "Fix a PDF that won't open or shows errors: its index is rebuilt and the pages that can be read are saved in a clean copy. It says what it found.",
  op: () => ({ op: "repair" }),
  checks: [
    "the broken cross-reference fixture is rebuilt and says so (engine golden exports_find_what_is_in_the_pages)",
    "edge: a healthy PDF comes back clean with 'Nothing looked broken'",
    "invalid: a file that isn't a PDF at all says so",
  ],
});
