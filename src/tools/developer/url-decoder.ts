import { ToolError, type ToolDef } from "../../core/types";

type Opt = { plus: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "url-decoder",
  name: "URL Decoder",
  category: "Developer",
  template: "text",
  keywords: ["url", "decode", "percent", "unescape", "uri", "decodeURIComponent"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Turns %20-style URL encoding back into readable text.",
  options: {
    defaults: { plus: true },
    fields: [{ key: "plus", label: "+ means space", type: "toggle", hint: "As in form data and query strings" }],
  },
  async run(text, o) {
    const s = o.plus === false ? text : text.replace(/\+/g, " ");
    try {
      return decodeURIComponent(s);
    } catch {
      const bad = s.match(/%(?![0-9a-f]{2})|%[0-9a-f]{2}/i)?.[0] ?? "%";
      throw new ToolError(`Can't decode: “${bad}” starts a broken %-sequence or invalid UTF-8.`);
    }
  },
  examples: [
    { name: "a query value", input: "a%26b%3Dc%20d%2F%C3%A9", expect: "a&b=c d/é" },
    { name: "edge: + is a space", input: "a+b%2Bc", expect: "a b+c" },
    { name: "edge: + kept", input: "a+b", opts: { plus: false }, expect: "a+b" },
    { name: "invalid: broken sequence", input: "100%", error: "broken" },
  ],
};
export default def;
