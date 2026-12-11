import { extractTool, trimUrl, URL_RE } from "../_lib/extract";

export default extractTool({
  id: "extract-urls",
  name: "Extract URLs",
  keywords: ["extract urls", "find links", "get links", "url extractor", "link grabber"],
  about: "Every web link in a text, one per line. Full stops and brackets around a link are left out.",
  find: (text) => Array.from(text.matchAll(URL_RE), (m) => trimUrl(m[0])).filter((u) => u.length > 4),
  examples: [
    {
      name: "links in prose",
      input: "See https://example.com/a?b=1, and (www.test.org/x). Again: https://example.com/a?b=1.",
      expect: "https://example.com/a?b=1\nwww.test.org/x",
    },
    {
      name: "edge: brackets inside a link stay",
      input: "Read https://en.wikipedia.org/wiki/Mercury_(planet).",
      expect: "https://en.wikipedia.org/wiki/Mercury_(planet)",
    },
    {
      name: "edge: sorted, repeats kept",
      input: "http://b.io http://a.io http://b.io",
      opts: { unique: false, sort: true },
      expect: "http://a.io\nhttp://b.io\nhttp://b.io",
    },
  ],
});
