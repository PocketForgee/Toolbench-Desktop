import { pdfTool } from "../_lib/pdftool";

type Opt = { written: boolean };

export default pdfTool<Opt>({
  id: "pdf-link-extractor",
  name: "PDF Link Extractor",
  keywords: ["pdf links", "extract urls from pdf", "list hyperlinks in pdf", "check pdf links", "pdf url finder"],
  about:
    "List every link in a PDF with its page: web addresses, jumps to other pages, and links to files. It can also find addresses written in the text that aren't clickable.",
  out: "text",
  options: {
    defaults: { written: true },
    fields: [{ key: "written", label: "Also find addresses written in the text", type: "toggle" }],
  },
  op: (o) => ({ op: "links", written: o.written }),
  checks: [
    "the fixture's link reads p.1 https://example.com/ (engine golden exports_find_what_is_in_the_pages)",
    "edge: a written address that's also a link is listed once",
    "invalid: a file that isn't a PDF says so",
  ],
});
