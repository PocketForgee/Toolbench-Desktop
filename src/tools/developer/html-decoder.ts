import type { ToolDef } from "../../core/types";
import { htmlDecode } from "../_lib/codec";

const def: ToolDef<string, string> = {
  id: "html-decoder",
  name: "HTML Decoder",
  category: "Developer",
  template: "text",
  keywords: ["html", "decode", "entities", "unescape", "nbsp", "amp"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Turns &amp;, &eacute;, &#233; and the like back into characters.",
  async run(text) {
    return htmlDecode(text);
  },
  examples: [
    { name: "named and numeric", input: "&lt;b&gt;caf&eacute; &#x1F600;&lt;/b&gt;", expect: "<b>café 😀</b>" },
    { name: "edge: unknown names stay", input: "&bogus; &amp;amp;", expect: "&bogus; &amp;" },
    { name: "edge: out-of-range number becomes �", input: "&#1114112;", expect: "\ufffd" },
  ],
};
export default def;
