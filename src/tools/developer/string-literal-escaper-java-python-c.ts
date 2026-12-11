import { ToolError, type ToolDef } from "../../core/types";

type Lang = "json" | "js" | "java" | "python" | "c";
type Opt = { mode: "escape" | "unescape"; lang: Lang; ascii: boolean };

const hx = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, "0");
const SIMPLE: Record<string, string> = {
  "\\": "\\\\",
  '"': '\\"',
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
  "\b": "\\b",
  "\f": "\\f",
};

/** A double-quoted literal body for the language. Control characters always escaped; non-ASCII on request. */
export function escapeLiteral(s: string, lang: Lang, ascii: boolean) {
  let out = "";
  for (const ch of s) {
    const n = ch.codePointAt(0)!;
    if (SIMPLE[ch] && !(lang === "python" && (ch === "\b" || ch === "\f"))) out += SIMPLE[ch];
    else if (n < 0x20 || n === 0x7f)
      out +=
        lang === "c" ? "\\" + n.toString(8).padStart(3, "0") : lang === "python" ? `\\x${hx(n, 2)}` : `\\u${hx(n, 4)}`;
    else if (ascii && n > 0x7f) {
      if ((lang === "python" || lang === "c") && n > 0xffff) out += `\\U${hx(n, 8)}`;
      else if (lang === "python" && n <= 0xff) out += `\\x${hx(n, 2)}`;
      else for (let i = 0; i < ch.length; i++) out += `\\u${hx(ch.charCodeAt(i), 4)}`;
    } else out += ch;
  }
  return out;
}

const ONE: Record<string, string> = {
  n: "\n",
  r: "\r",
  t: "\t",
  b: "\b",
  f: "\f",
  v: "\v",
  a: "\x07",
  "0": "\0",
  e: "\x1b",
};

/** Reads the common escapes of all five languages. Unknown escapes keep the character, as JavaScript does. */
export function unescapeLiteral(s: string) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c !== "\\") {
      out += c;
      continue;
    }
    const n = s[++i];
    if (n === undefined) throw new ToolError("The text ends with a lone backslash.");
    const take = (re: RegExp, len: number, what: string) => {
      const m = s.slice(i + 1, i + 1 + len).match(re);
      if (!m) throw new ToolError(`\\${n} needs ${what}, at “${s.slice(i - 1, i + 1 + len)}”.`);
      i += m[0].length;
      return m;
    };
    if (n === "u" && s[i + 1] === "{") {
      const m = take(/^\{([0-9a-fA-F]{1,6})\}/, 8, "hex digits in braces");
      const cp = parseInt(m[1]!, 16);
      if (cp > 0x10ffff) throw new ToolError(`\\u{${m[1]}} is past the last code point.`);
      out += String.fromCodePoint(cp);
    } else if (n === "u") out += String.fromCharCode(parseInt(take(/^[0-9a-fA-F]{4}/, 4, "4 hex digits")[0], 16));
    else if (n === "U") {
      const cp = parseInt(take(/^[0-9a-fA-F]{8}/, 8, "8 hex digits")[0], 16);
      if (cp > 0x10ffff) throw new ToolError("A \\U escape is past the last code point (0010FFFF).");
      out += String.fromCodePoint(cp);
    } else if (n === "x") out += String.fromCharCode(parseInt(take(/^[0-9a-fA-F]{1,2}/, 2, "hex digits")[0], 16));
    else if (/[0-7]/.test(n) && /[0-7]/.test(s[i + 1] ?? "")) {
      const m = s.slice(i, i + 3).match(/^[0-7]{1,3}/)![0];
      i += m.length - 1;
      out += String.fromCharCode(parseInt(m, 8) & 0xff);
    } else out += ONE[n] ?? (n === "\n" ? "" : n);
  }
  return out;
}

const def: ToolDef<string, string, Opt> = {
  id: "string-literal-escaper-java-python-c",
  name: "String Literal Escaper (Java/Python/C)",
  category: "Developer",
  template: "text",
  keywords: [
    "escape",
    "string literal",
    "java",
    "python",
    "c",
    "json",
    "javascript",
    "quotes",
    "backslash",
    "unescape",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: 'Makes text safe inside a "…" string in code, or reads escapes back to text.',
  options: {
    defaults: { mode: "escape", lang: "java", ascii: false },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["escape", "Escape"],
          ["unescape", "Unescape"],
        ],
      },
      {
        key: "lang",
        label: "Language",
        type: "chips",
        choices: [
          ["java", "Java"],
          ["python", "Python"],
          ["c", "C/C++"],
          ["js", "JavaScript"],
          ["json", "JSON"],
        ],
        when: (o) => o.mode !== "unescape",
      },
      {
        key: "ascii",
        label: "Escape non-ASCII",
        type: "toggle",
        hint: "é becomes \\u00E9",
        when: (o) => o.mode !== "unescape",
      },
    ],
  },
  async run(text, o) {
    if (o.mode === "unescape") return unescapeLiteral(text);
    const lang: Lang = (["json", "js", "java", "python", "c"] as const).includes(o.lang) ? o.lang : "java";
    return escapeLiteral(text, lang, o.ascii === true);
  },
  examples: [
    { name: "Java", input: 'She said "hi"\n\tC:\\temp', expect: 'She said \\"hi\\"\\n\\tC:\\\\temp' },
    {
      name: "edge: Python, non-ASCII and control",
      input: "é😀\x01",
      opts: { lang: "python", ascii: true },
      expect: "\\xE9\\U0001F600\\x01",
    },
    { name: "edge: C uses octal for control", input: "a\x01b", opts: { lang: "c" }, expect: "a\\001b" },
    {
      name: "edge: unescape all styles",
      input: "\\u00e9 \\U0001F600 \\x41 \\101 \\n",
      opts: { mode: "unescape" },
      expect: "é 😀 A A \n",
    },
    { name: "invalid: short \\u", input: "\\u12", opts: { mode: "unescape" }, error: "4 hex digits" },
  ],
};
export default def;
