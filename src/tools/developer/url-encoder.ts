import type { ToolDef } from "../../core/types";

type Opt = { mode: "component" | "url"; plus: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "url-encoder",
  name: "URL Encoder",
  category: "Developer",
  template: "text",
  keywords: ["url", "encode", "percent", "escape", "uri", "query string", "encodeURIComponent"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Percent-encodes text for a URL: one query value, or a whole address.",
  options: {
    defaults: { mode: "component", plus: false },
    fields: [
      {
        key: "mode",
        label: "Encode",
        type: "segmented",
        choices: [
          ["component", "A value"],
          ["url", "Whole URL"],
        ],
      },
      {
        key: "plus",
        label: "Spaces as +",
        type: "toggle",
        hint: "Form style (application/x-www-form-urlencoded)",
        when: (o) => o.mode !== "url",
      },
    ],
  },
  async run(text, o) {
    // Lone surrogates can't be percent-encoded; replace them rather than throw.
    const s = text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
    if (o.mode === "url") return encodeURI(s);
    const e = encodeURIComponent(s);
    return o.plus === true ? e.replace(/%20/g, "+") : e;
  },
  examples: [
    { name: "a query value", input: "a&b=c d/é", expect: "a%26b%3Dc%20d%2F%C3%A9" },
    {
      name: "edge: whole URL keeps its structure",
      input: "https://ex.com/a b?q=ü#x",
      opts: { mode: "url" },
      expect: "https://ex.com/a%20b?q=%C3%BC#x",
    },
    { name: "edge: spaces as plus", input: "a b", opts: { plus: true }, expect: "a+b" },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
