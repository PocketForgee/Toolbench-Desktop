import type { ToolDef } from "../../core/types";
import { toAsciiDomain, toUnicodeDomain } from "../_lib/codec";

type Opt = { mode: "auto" | "encode" | "decode" };

const def: ToolDef<string, string, Opt> = {
  id: "punycode-idn-converter",
  name: "Punycode / IDN Converter",
  category: "Developer",
  template: "text",
  keywords: ["punycode", "idn", "xn--", "domain", "international domain", "homograph", "idna"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "International domain names to xn-- Punycode (RFC 3492) and back. Emails and URLs work too.",
  options: {
    defaults: { mode: "auto" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["encode", "To xn--"],
          ["decode", "To Unicode"],
        ],
      },
    ],
  },
  async run(text, o) {
    const toAscii = o.mode === "encode" || (o.mode !== "decode" && /[\u0080-\uffff]/.test(text));
    return toAscii ? toAsciiDomain(text) : toUnicodeDomain(text);
  },
  examples: [
    { name: "to Punycode", input: "münchen.de", expect: "xn--mnchen-3ya.de" },
    { name: "edge: back, auto", input: "https://xn--bcher-kva.example/path", expect: "https://bücher.example/path" },
    { name: "edge: CJK label", input: "例え.jp", expect: "xn--r8jz45g.jp" },
    {
      name: "invalid: broken xn-- label",
      input: "xn--zzzzzzzzzzzzzz.com",
      opts: { mode: "decode" },
      error: "isn't valid Punycode",
    },
  ],
};
export default def;
