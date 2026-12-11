import type { ToolDef } from "../../core/types";
import { lineCol } from "../_lib/markup";

type Opt = { remove: boolean };

// Characters that take no room or look like a plain space, with the name people search for.
const NAMES: Record<number, string> = {
  0x00a0: "no-break space",
  0x00ad: "soft hyphen",
  0x034f: "combining grapheme joiner",
  0x061c: "Arabic letter mark",
  0x115f: "Hangul choseong filler",
  0x1160: "Hangul jungseong filler",
  0x180e: "Mongolian vowel separator",
  0x200b: "zero-width space",
  0x200c: "zero-width non-joiner",
  0x200d: "zero-width joiner",
  0x200e: "left-to-right mark",
  0x200f: "right-to-left mark",
  0x202a: "left-to-right embedding",
  0x202b: "right-to-left embedding",
  0x202c: "pop directional formatting",
  0x202d: "left-to-right override",
  0x202e: "right-to-left override",
  0x202f: "narrow no-break space",
  0x205f: "medium mathematical space",
  0x2060: "word joiner",
  0x2061: "function application",
  0x2062: "invisible times",
  0x2063: "invisible separator",
  0x2064: "invisible plus",
  0x2066: "left-to-right isolate",
  0x2067: "right-to-left isolate",
  0x2068: "first strong isolate",
  0x2069: "pop directional isolate",
  0x3000: "ideographic space",
  0x3164: "Hangul filler",
  0xfeff: "byte order mark (zero-width no-break space)",
  0xffa0: "halfwidth Hangul filler",
};
const name = (cp: number) =>
  NAMES[cp] ??
  (cp >= 0x2000 && cp <= 0x200a
    ? "typographic space"
    : cp >= 0xe0000 && cp <= 0xe007f
      ? `tag character (hidden “${String.fromCharCode(cp - 0xe0000)}”)`
      : cp >= 0xfe00 && cp <= 0xfe0f
        ? "variation selector"
        : cp >= 0xe0100 && cp <= 0xe01ef
          ? "variation selector"
          : null);

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const hex = (cp: number) => "U+" + cp.toString(16).toUpperCase().padStart(4, "0");

const def: ToolDef<string, string, Opt> = {
  id: "invisible-character-detector",
  name: "Invisible Character Detector",
  category: "Text & writing",
  template: "text",
  keywords: [
    "invisible characters",
    "zero width space",
    "hidden characters",
    "bidi",
    "trojan source",
    "nbsp",
    "watermark",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Finds characters you can't see: zero-width spaces, direction overrides (the Trojan Source trick), hidden tag text, no-break spaces. Joiners inside emoji are left alone when cleaning.",
  options: {
    defaults: { remove: false },
    fields: [
      {
        key: "remove",
        label: "Show the text with them removed",
        type: "toggle",
        hint: "No-break and odd spaces become plain spaces",
      },
    ],
  },
  async run(text, o) {
    const found: string[] = [];
    let clean = "",
      at = 0;
    for (const { segment: g } of graphemes.segment(text)) {
      // Joiners and variation selectors are part of emoji like 👩‍💻 and ❤️.
      const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g);
      let i = at;
      for (const ch of g) {
        const cp = ch.codePointAt(0)!;
        const n = name(cp);
        if (n && !(emoji && (cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0020 && cp <= 0xe007f)))) {
          const { line, col } = lineCol(text, i);
          found.push(`Line ${line}, col ${col}: ${hex(cp)} ${n}`);
          if (/\s/.test(ch) && cp !== 0xfeff) clean += " ";
        } else clean += ch;
        i += ch.length;
      }
      at += g.length;
    }
    if (o.remove === true) return clean;
    if (!found.length) return text ? "No invisible characters." : "";
    return `${found.length} found\n\n${found.join("\n")}`;
  },
  examples: [
    {
      name: "hidden characters",
      input: "pass\u200bword\nprice\u00a0€5 \u202Eevil",
      expect:
        "3 found\n\nLine 1, col 5: U+200B zero-width space\nLine 2, col 6: U+00A0 no-break space\nLine 2, col 10: U+202E right-to-left override",
    },
    {
      name: "edge: clean, keeping emoji joiners",
      input: "\ufeffdev 👩‍💻\u00a0ok\u200b",
      opts: { remove: true },
      expect: "dev 👩‍💻 ok",
    },
    {
      name: "edge: tag characters reveal hidden text",
      input: "hi\u{E0061}",
      expect: "1 found\n\nLine 1, col 3: U+E0061 tag character (hidden “a”)",
    },
  ],
};
export default def;
