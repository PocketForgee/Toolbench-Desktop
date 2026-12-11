import type { ToolDef } from "../../core/types";
import { hexEncode, utf8 } from "../_lib/codec";

type Opt = { sep: "none" | "space" | "colon"; upper: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "hex-encoder",
  name: "Hex Encoder",
  category: "Developer",
  template: "text",
  keywords: ["hex", "hexadecimal", "encode", "bytes", "utf-8", "base16"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to hexadecimal bytes (UTF-8).",
  options: {
    defaults: { sep: "space", upper: false },
    fields: [
      {
        key: "sep",
        label: "Between bytes",
        type: "segmented",
        choices: [
          ["none", "Nothing"],
          ["space", "Space"],
          ["colon", "Colon"],
        ],
      },
      { key: "upper", label: "Capital letters", type: "toggle" },
    ],
  },
  async run(text, o) {
    return hexEncode(utf8(text), o.sep === "none" ? "" : o.sep === "colon" ? ":" : " ", o.upper === true);
  },
  examples: [
    { name: "ASCII", input: "Hi!", expect: "48 69 21" },
    { name: "edge: UTF-8, colons, capitals", input: "é", opts: { sep: "colon", upper: true }, expect: "C3:A9" },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
