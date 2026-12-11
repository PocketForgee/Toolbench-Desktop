import { ToolError, type ToolDef } from "../../core/types";
import { codePoints, fromCodePoints } from "../_lib/codec";

type Opt = { mode: "encode" | "decode" };

const def: ToolDef<string, string, Opt> = {
  id: "text-unicode-code-points",
  name: "Text ⇄ Unicode Code Points",
  category: "Developer",
  template: "text",
  keywords: ["unicode", "code point", "U+", "codepoint", "hex", "character"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to U+ code points, and back.",
  options: {
    defaults: { mode: "encode" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["encode", "Text → U+"],
          ["decode", "U+ → text"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (o.mode !== "decode")
      return codePoints(text)
        .map((n) => "U+" + n.toString(16).toUpperCase().padStart(4, "0"))
        .join(" ");
    const parts = text
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean);
    return fromCodePoints(
      parts.map((p) => {
        const h = p.replace(/^(U\+|\\u\{?|0x)/i, "").replace(/\}$/, "");
        if (!/^[0-9a-f]{1,6}$/i.test(h)) throw new ToolError(`“${p.slice(0, 12)}” isn't a code point like U+00E9.`);
        return parseInt(h, 16);
      }),
    );
  },
  examples: [
    { name: "to code points", input: "Aé😀", expect: "U+0041 U+00E9 U+1F600" },
    { name: "edge: back from mixed styles", input: "U+0041 0xE9 \\u{1F600}", opts: { mode: "decode" }, expect: "Aé😀" },
    { name: "invalid: a surrogate", input: "U+D800", opts: { mode: "decode" }, error: "isn't a Unicode code point" },
    { name: "invalid: not hex", input: "U+XYZ", opts: { mode: "decode" }, error: "isn't a code point" },
  ],
};
export default def;
