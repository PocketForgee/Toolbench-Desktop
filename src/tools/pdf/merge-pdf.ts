import { pdfTool } from "../_lib/pdftool";

type Opt = { bookmarks: boolean };

export default pdfTool<Opt>({
  id: "merge-pdf",
  name: "Merge PDF",
  keywords: ["merge pdf", "combine pdf", "join pdf files", "pdf binder", "put pdfs together"],
  about:
    "Join PDFs into one, in the order you set. Each file becomes a bookmark, so the parts are easy to find. Forms stay fillable. Locked PDFs need Unlock PDF first.",
  file: { many: true, ordered: true, hint: "Pick the PDFs, then move them into order." },
  options: {
    defaults: { bookmarks: true },
    fields: [{ key: "bookmarks", label: "A bookmark for each file", type: "toggle" }],
  },
  op: (o) => ({ op: "merge", name: "merged", bookmarks: o.bookmarks }),
  checks: [
    "three parts merge back into the five pages, text intact, one bookmark each (engine test split_merge_and_interleave)",
    "edge: 20 files of 100 pages merge into 2,000 in seconds (engine golden big_files_stay_quick)",
    "invalid: a file that isn't a PDF stops the merge and names the file (engine golden not_pdfs_fail_cleanly)",
  ],
});
