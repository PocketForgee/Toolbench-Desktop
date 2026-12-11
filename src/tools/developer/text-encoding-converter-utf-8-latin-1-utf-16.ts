import { ToolError, type ToolDef } from "../../core/types";
import { hexDecode, hexEncode } from "../_lib/codec";

type Enc = "utf-8" | "utf-16le" | "utf-16be" | "latin-1" | "windows-1252";
type Opt = { mode: "fix" | "encode" | "decode"; enc: Enc };

// Windows-1252 differs from Latin-1 only in 0x80–0x9F. undefined marks the five unused bytes.
const CP1252 = [
  0x20ac,
  undefined,
  0x201a,
  0x0192,
  0x201e,
  0x2026,
  0x2020,
  0x2021,
  0x02c6,
  0x2030,
  0x0160,
  0x2039,
  0x0152,
  undefined,
  0x017d,
  undefined,
  undefined,
  0x2018,
  0x2019,
  0x201c,
  0x201d,
  0x2022,
  0x2013,
  0x2014,
  0x02dc,
  0x2122,
  0x0161,
  0x203a,
  0x0153,
  undefined,
  0x017e,
  0x0178,
];
const FROM_1252 = new Map(CP1252.flatMap((cp, i) => (cp === undefined ? [] : [[cp, 0x80 + i] as const])));

export function encode(s: string, enc: Enc): Uint8Array {
  if (enc === "utf-8") return new TextEncoder().encode(s);
  if (enc === "utf-16le" || enc === "utf-16be") {
    const out = new Uint8Array(s.length * 2);
    for (let i = 0; i < s.length; i++) {
      const u = s.charCodeAt(i);
      out[i * 2 + (enc === "utf-16le" ? 0 : 1)] = u & 255;
      out[i * 2 + (enc === "utf-16le" ? 1 : 0)] = u >> 8;
    }
    return out;
  }
  const out: number[] = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const b =
      enc === "windows-1252"
        ? (FROM_1252.get(cp) ?? (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff) ? cp : -1))
        : cp <= 0xff
          ? cp
          : -1;
    if (b < 0)
      throw new ToolError(
        `“${ch}” (U+${cp.toString(16).toUpperCase().padStart(4, "0")}) has no byte in ${enc === "latin-1" ? "Latin-1" : "Windows-1252"}.`,
      );
    out.push(b);
  }
  return new Uint8Array(out);
}

export function decode(b: Uint8Array, enc: Enc): string {
  if (enc === "latin-1") return Array.from(b, (x) => String.fromCharCode(x)).join("");
  if (enc === "windows-1252")
    return Array.from(b, (x) => {
      const cp = x >= 0x80 && x <= 0x9f ? CP1252[x - 0x80] : x;
      if (cp === undefined) throw new ToolError(`Byte ${x.toString(16).toUpperCase()} isn't used in Windows-1252.`);
      return String.fromCodePoint(cp);
    }).join("");
  if (enc !== "utf-8" && b.length % 2) throw new ToolError("UTF-16 needs an even number of bytes.");
  try {
    return new TextDecoder(enc, { fatal: true }).decode(b);
  } catch {
    throw new ToolError(`These bytes aren't valid ${enc.toUpperCase()}.`);
  }
}

const def: ToolDef<string, string, Opt> = {
  id: "text-encoding-converter-utf-8-latin-1-utf-16",
  name: "Text Encoding Converter (UTF-8/Latin-1/UTF-16)",
  category: "Developer",
  template: "converter",
  keywords: ["encoding", "utf-8", "latin-1", "utf-16", "mojibake", "windows-1252", "charset", "garbled text"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Repairs garbled text like cafÃ©, and shows text as bytes in UTF-8, UTF-16, Latin-1 or Windows-1252.",
  options: {
    defaults: { mode: "fix", enc: "utf-8" },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["fix", "Fix garbled"],
          ["encode", "Text → bytes"],
          ["decode", "Bytes → text"],
        ],
      },
      {
        key: "enc",
        label: "Encoding",
        type: "select",
        choices: [
          ["utf-8", "UTF-8"],
          ["utf-16le", "UTF-16 LE"],
          ["utf-16be", "UTF-16 BE"],
          ["latin-1", "Latin-1 (ISO-8859-1)"],
          ["windows-1252", "Windows-1252"],
        ],
        when: (o) => o.mode !== "fix",
      },
    ],
  },
  async run(text, o) {
    if (!text) return "";
    const enc: Enc = ["utf-8", "utf-16le", "utf-16be", "latin-1", "windows-1252"].includes(o.enc) ? o.enc : "utf-8";
    if (o.mode === "encode") return hexEncode(encode(text, enc), " ", true);
    if (o.mode === "decode") return decode(hexDecode(text), enc);
    // UTF-8 read as Windows-1252 (the usual way text gets garbled); repeated until it stops changing.
    let s = text;
    for (let i = 0; i < 3; i++) {
      let next: string;
      try {
        next = decode(encode(s, "windows-1252"), "utf-8");
      } catch {
        break;
      }
      if (next === s) break;
      s = next;
    }
    if (s === text) throw new ToolError("This text doesn't look garbled: it isn't UTF-8 read as Windows-1252.");
    return s;
  },
  examples: [
    { name: "garbled to clean", input: "CafÃ© costs â‚¬5 â€” isnâ€™t it?", expect: "Café costs €5 — isn’t it?" },
    {
      name: "edge: text to UTF-16 LE bytes",
      input: "Hé",
      opts: { mode: "encode", enc: "utf-16le" },
      expect: "48 00 E9 00",
    },
    {
      name: "edge: Latin-1 bytes to text",
      input: "63 61 66 E9",
      opts: { mode: "decode", enc: "latin-1" },
      expect: "café",
    },
    { name: "invalid: nothing to fix", input: "plain text", error: "doesn't look garbled" },
    {
      name: "invalid: emoji has no Latin-1 byte",
      input: "😀",
      opts: { mode: "encode", enc: "latin-1" },
      error: "has no byte",
    },
  ],
};
export default def;
