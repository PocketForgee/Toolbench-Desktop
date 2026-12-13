import { pdfTool } from "../_lib/pdftool";

type Opt = { outline: string };

export default pdfTool<Opt>({
  id: "pdf-bookmarks-editor",
  name: "PDF Bookmarks Editor",
  keywords: [
    "pdf bookmarks editor",
    "edit pdf outline",
    "add bookmarks to pdf",
    "pdf table of contents",
    "pdf chapters",
  ],
  about:
    "Read, write and change the bookmarks of a PDF as plain text: one a line, the page after a |, two spaces in for each level. Run it empty first to get the bookmarks it has.",
  options: {
    defaults: { outline: "" },
    fields: [
      {
        key: "outline",
        label: "Bookmarks",
        type: "text",
        multiline: true,
        placeholder: "Introduction | 1\n  Background | 2\nResults | 5",
        hint: "Leave empty and run to see the bookmarks it has now.",
      },
    ],
  },
  op: (o) => ({ op: "bookmarks", outline: o.outline }),
  checks: [
    "Start | 1 with Inside | 1 under it saves and reads back the same (engine golden marks_land_on_every_page)",
    "edge: a PDF without bookmarks shows how to write them",
    "invalid: a page past the end says which line is wrong",
  ],
});
