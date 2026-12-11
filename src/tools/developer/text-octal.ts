import type { ToolDef } from "../../core/types";
import { fromUtf8, radixDecode, radixEncode, utf8 } from "../_lib/codec";

type Opt = { mode: "encode" | "decode" };

const def: ToolDef<string, string, Opt> = {
  id: "text-octal",
  name: "Text ⇄ Octal",
  category: "Developer",
  template: "text",
  keywords: ["octal", "base 8", "text to octal", "octal to text", "bytes"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to octal bytes (UTF-8), and back.",
  options: {
    defaults: { mode: "encode" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["encode", "Text → octal"],
          ["decode", "Octal → text"],
        ],
      },
    ],
  },
  async run(text, o) {
    return o.mode === "decode" ? fromUtf8(radixDecode(text, 8), "This octal") : radixEncode(utf8(text), 8);
  },
  examples: [
    { name: "to octal", input: "Hi", expect: "110 151" },
    { name: "edge: back", input: "110 151", opts: { mode: "decode" }, expect: "Hi" },
    { name: "invalid: an 8 in octal", input: "118", opts: { mode: "decode" }, error: "Not octal" },
    { name: "invalid: more than a byte", input: "777", opts: { mode: "decode" }, error: "more than one byte" },
  ],
};
export default def;
