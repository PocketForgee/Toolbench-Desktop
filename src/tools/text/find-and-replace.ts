import { ToolError, type ToolDef } from "../../core/types";

type Opt = { find: string; replace: string; regex: boolean; matchCase: boolean; wholeWord: boolean };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const def: ToolDef<string, string, Opt> = {
  id: "find-and-replace",
  name: "Find & Replace",
  category: "Text & writing",
  template: "text",
  keywords: ["find and replace", "search replace", "replace text", "substitute", "regex replace", "bulk replace"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Replaces every match in the text. With regex on, $1 in the replacement inserts the first captured group; \\n is a new line.",
  worker: true,
  options: {
    defaults: { find: "", replace: "", regex: false, matchCase: false, wholeWord: false },
    fields: [
      { key: "find", label: "Find", type: "text", placeholder: "colour" },
      {
        key: "replace",
        label: "Replace with",
        type: "text",
        placeholder: "color",
        hint: "Leave empty to delete matches",
      },
      { key: "matchCase", label: "Match capitals", type: "toggle" },
      { key: "wholeWord", label: "Whole words only", type: "toggle" },
      { key: "regex", label: "Regular expression", type: "toggle" },
    ],
  },
  async run(text, o) {
    const find = typeof o.find === "string" ? o.find : "";
    if (!find) return text;
    const rep = (typeof o.replace === "string" ? o.replace : "").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
    let src = o.regex === true ? find : escape(find);
    if (o.wholeWord === true) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
    let re: RegExp;
    try {
      // m: ^ and $ match at each line, as people expect in a text editor.
      re = new RegExp(src, `g${o.matchCase === true ? "" : "i"}u${o.regex === true ? "m" : ""}`);
    } catch (e) {
      throw new ToolError(
        `That pattern isn't valid: ${(e as Error).message.replace(/^Invalid regular expression: /, "")}`,
      );
    }
    // Plain mode: the replacement is literal, so "$5" stays "$5".
    return o.regex === true ? text.replace(re, rep) : text.replace(re, () => rep);
  },
  examples: [
    {
      name: "plain words, any capitals",
      input: "Colour and colour and COLOUR",
      opts: { find: "colour", replace: "color" },
      expect: "color and color and color",
    },
    {
      name: "edge: regex groups swap names",
      input: "Lee, Ana\nKhan, Omar",
      opts: { find: "^(\\w+), (\\w+)$", replace: "$2 $1", regex: true },
      expect: "Ana Lee\nOmar Khan",
    },
    {
      name: "edge: whole words, literal $",
      input: "cat catalog cat.",
      opts: { find: "cat", replace: "$5 dog", wholeWord: true },
      expect: "$5 dog catalog $5 dog.",
    },
    { name: "invalid: bad regex", input: "x", opts: { find: "(", regex: true }, error: "isn't valid" },
  ],
};
export default def;
