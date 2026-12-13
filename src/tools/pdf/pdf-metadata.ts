import { pdfTool } from "../_lib/pdftool";

type Opt = { title: string; author: string; subject: string; keywords: string };

export default pdfTool<Opt>({
  id: "pdf-metadata",
  name: "PDF Metadata",
  keywords: ["pdf metadata", "edit pdf title", "pdf author", "pdf properties", "change pdf info"],
  about:
    "See a PDF's title, author, subject, keywords, the app that made it and its dates. Type in any you want to change; blank fields are left as they are.",
  options: {
    defaults: { title: "", author: "", subject: "", keywords: "" },
    fields: [
      { key: "title", label: "Title", type: "text", placeholder: "Keep" },
      { key: "author", label: "Author", type: "text", placeholder: "Keep" },
      { key: "subject", label: "Subject", type: "text", placeholder: "Keep" },
      { key: "keywords", label: "Keywords", type: "text", placeholder: "Keep" },
    ],
  },
  op: (o) => ({ op: "meta", ...o }),
  checks: [
    "a new title and author are written and read back (engine test reports_read_the_file)",
    "edge: with every field blank it only shows the details and saves nothing",
    "invalid: a file that isn't a PDF says so",
  ],
});
