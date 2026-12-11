import { EMAIL_RE, extractTool } from "../_lib/extract";

export default extractTool({
  id: "extract-emails",
  name: "Extract Emails",
  keywords: ["extract emails", "find email addresses", "email extractor", "email list", "harvest emails"],
  about: "Every email address in a text, one per line. Repeats with different capitals count once.",
  find: (text) => Array.from(text.matchAll(EMAIL_RE), (m) => m[0].replace(/^[.]+|[.]+$/g, "")),
  key: (s) => s.toLowerCase(),
  examples: [
    {
      name: "addresses in text",
      input: "Mail ana@example.com or Bo.Lee+news@mail.example.org. Not: @handle, a@b",
      expect: "ana@example.com\nBo.Lee+news@mail.example.org",
    },
    {
      name: "edge: case-insensitive repeats, international",
      input: "ANA@example.com, ana@example.com, josé@exämple.de",
      expect: "ANA@example.com\njosé@exämple.de",
    },
    { name: "edge: none", input: "no addresses here", expect: "" },
  ],
});
