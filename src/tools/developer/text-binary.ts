import type { ToolDef } from "../../core/types";
import { fromUtf8, radixDecode, radixEncode, utf8 } from "../_lib/codec";

type Opt = { mode: "encode" | "decode" };

const def: ToolDef<string, string, Opt> = {
  id: "text-binary",
  name: "Text ⇄ Binary",
  category: "Developer",
  template: "text",
  keywords: ["binary", "bits", "01", "text to binary", "binary to text", "bytes"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to 8-bit binary bytes (UTF-8), and back.",
  options: {
    defaults: { mode: "encode" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["encode", "Text → binary"],
          ["decode", "Binary → text"],
        ],
      },
    ],
  },
  async run(text, o) {
    return o.mode === "decode" ? fromUtf8(radixDecode(text, 2), "This binary") : radixEncode(utf8(text), 2);
  },
  examples: [
    { name: "to binary", input: "Hi", expect: "01001000 01101001" },
    { name: "edge: back, without spaces", input: "0100100001101001", opts: { mode: "decode" }, expect: "Hi" },
    { name: "edge: UTF-8 takes two bytes", input: "é", expect: "11000011 10101001" },
    { name: "invalid: a 2 in binary", input: "0120", opts: { mode: "decode" }, error: "Not binary" },
  ],
};
export default def;
