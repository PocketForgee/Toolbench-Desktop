import type { ToolDef } from "../../core/types";
import { base32Decode, base32Encode, fromUtf8, utf8 } from "../_lib/codec";

type Opt = { mode: "encode" | "decode" };

const def: ToolDef<string, string, Opt> = {
  id: "base32-encode-decode",
  name: "Base32 Encode / Decode",
  category: "Developer",
  template: "text",
  keywords: ["base32", "rfc 4648", "encode", "decode", "totp secret", "2fa"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to Base32 (RFC 4648), and back. Decoding ignores case, spaces and padding.",
  options: {
    defaults: { mode: "encode" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["encode", "Encode"],
          ["decode", "Decode"],
        ],
      },
    ],
  },
  async run(text, o) {
    return o.mode === "decode" ? fromUtf8(base32Decode(text), "This Base32") : base32Encode(utf8(text));
  },
  examples: [
    { name: "RFC 4648 vector", input: "foobar", expect: "MZXW6YTBOI======" },
    { name: "edge: decode lower case, no padding", input: "mzxw6ytboi", opts: { mode: "decode" }, expect: "foobar" },
    { name: "invalid: 0 and 1 aren't Base32", input: "MZ01", opts: { mode: "decode" }, error: "Not Base32" },
  ],
};
export default def;
