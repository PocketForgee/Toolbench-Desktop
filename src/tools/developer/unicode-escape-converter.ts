import { ToolError, type ToolDef } from "../../core/types";

type Opt = { mode: "encode" | "decode"; style: "u4" | "ubrace" | "python"; all: boolean };

const hex = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, "0");

export function escapeUnicode(s: string, style: Opt["style"], all: boolean) {
  let out = "";
  for (const ch of s) {
    const n = ch.codePointAt(0)!;
    if (!all && n >= 0x20 && n < 0x7f) out += ch;
    else if (style === "ubrace") out += `\\u{${hex(n, 1)}}`;
    else if (style === "python" && n > 0xffff) out += `\\U${hex(n, 8)}`;
    // UTF-16 units: astral characters become a surrogate pair, as Java, JSON and JS expect.
    else for (let i = 0; i < ch.length; i++) out += `\\u${hex(ch.charCodeAt(i), 4)}`;
  }
  return out;
}

export function unescapeUnicode(s: string) {
  return s.replace(
    /\\u\{([0-9a-fA-F]{1,6})\}|\\U([0-9a-fA-F]{8})|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|\\u/g,
    (m, br, big, u4, x) => {
      if (u4) return String.fromCharCode(parseInt(u4, 16));
      if (x) return String.fromCharCode(parseInt(x, 16));
      if (br === undefined && big === undefined) throw new ToolError("A \\u escape needs 4 hex digits, like \\u00E9.");
      const n = parseInt(br ?? big, 16);
      if (!(n <= 0x10ffff)) throw new ToolError(`“${m}” is past the last code point (10FFFF).`);
      return String.fromCodePoint(n);
    },
  );
}

const def: ToolDef<string, string, Opt> = {
  id: "unicode-escape-converter",
  name: "Unicode Escape Converter",
  category: "Developer",
  template: "text",
  keywords: ["unicode", "escape", "\\u", "unescape", "java", "json", "python", "surrogate"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Characters to \\u escapes (Java, JSON, JS, Python), and back.",
  options: {
    defaults: { mode: "encode", style: "u4", all: false },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["encode", "Escape"],
          ["decode", "Unescape"],
        ],
      },
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["u4", "\\uXXXX"],
          ["ubrace", "\\u{…}"],
          ["python", "Python"],
        ],
        when: (o) => o.mode !== "decode",
      },
      { key: "all", label: "Escape ASCII too", type: "toggle", when: (o) => o.mode !== "decode" },
    ],
  },
  async run(text, o) {
    if (o.mode === "decode") return unescapeUnicode(text);
    const style = o.style === "ubrace" || o.style === "python" ? o.style : "u4";
    return escapeUnicode(text, style, o.all === true);
  },
  examples: [
    { name: "Java/JSON style with a surrogate pair", input: "café 😀", expect: "caf\\u00E9 \\uD83D\\uDE00" },
    { name: "edge: Python uses \\U for emoji", input: "😀", opts: { style: "python" }, expect: "\\U0001F600" },
    {
      name: "edge: unescape every style",
      input: "\\u00e9 \\u{1F600} \\U0001F600 \\uD83D\\uDE00 \\x41",
      opts: { mode: "decode" },
      expect: "é 😀 😀 😀 A",
    },
    { name: "invalid: short escape", input: "\\u12", opts: { mode: "decode" }, error: "4 hex digits" },
  ],
};
export default def;
