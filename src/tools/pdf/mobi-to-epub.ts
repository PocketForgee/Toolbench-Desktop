import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

const def: ToolDef<FileJob, FileResult> = {
  id: "mobi-to-epub",
  name: "MOBI to EPUB",
  category: "PDF",
  template: "file",
  keywords: ["mobi to epub", "kindle to epub", "azw to epub", "convert ebook", "prc to epub", "open mobi"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Turns Kindle books (.mobi, .azw, .prc) without DRM into EPUB, which every reading app opens, with the chapters, contents and pictures. Books locked with DRM, and newer AZW3-only books, can't be converted.",
  file: {
    accept: ["application/x-mobipocket-ebook", "application/vnd.amazon.ebook", "application/octet-stream"],
    exts: ["mobi", "azw", "prc"],
    reject: "Not a Kindle book. Pick a .mobi, .azw or .prc file.",
    noun: ["book", "books"],
    verb: ["Converting", "Convert"],
    hint: "DRM-free Kindle books, like ones from Project Gutenberg or your own.",
    hand: "converted on this phone",
  },
  run(input, _o, ctx) {
    return runJob("formats", input, { op: "mobi" }, ctx.signal);
  },
  examples: [
    {
      name: "chapters become well-formed XHTML with their pictures (engine test mobi_html_becomes_well_formed_chapters)",
      input: { files: [] },
    },
    { name: "edge: a paragraph left open is closed before the next", input: { files: [] } },
    { name: "invalid: a damaged book is refused, never a crash (engine test)", input: { files: [] } },
  ],
};
export default def;
