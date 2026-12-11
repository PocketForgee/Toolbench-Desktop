import type { ToolDef } from "../../core/types";
import { fromUtf8, hexDecode } from "../_lib/codec";

const def: ToolDef<string, string> = {
  id: "hex-decoder",
  name: "Hex Decoder",
  category: "Developer",
  template: "text",
  keywords: ["hex", "hexadecimal", "decode", "bytes", "base16", "0x"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Hexadecimal bytes back to text. Spaces, colons and 0x are fine.",
  async run(text) {
    return fromUtf8(hexDecode(text), "This hex");
  },
  examples: [
    { name: "spaced", input: "48 69 21", expect: "Hi!" },
    { name: "edge: 0x and colons", input: "0xC3:0xA9", expect: "é" },
    { name: "invalid: odd digits", input: "486", error: "odd number" },
    { name: "invalid: not hex", input: "zz", error: "Not hex" },
  ],
};
export default def;
