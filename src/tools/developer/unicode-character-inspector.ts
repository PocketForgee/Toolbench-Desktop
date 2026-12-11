import type { ToolDef } from "../../core/types";
import { hexEncode, utf8 } from "../_lib/codec";

// Unicode general categories, tested with \p{…} so the browser's own Unicode data answers.
const CATS: [RegExp, string][] = [
  [/\p{Lu}/u, "Uppercase letter"],
  [/\p{Ll}/u, "Lowercase letter"],
  [/\p{Lt}/u, "Titlecase letter"],
  [/\p{Lm}/u, "Modifier letter"],
  [/\p{Lo}/u, "Letter"],
  [/\p{Mn}/u, "Combining mark"],
  [/\p{Mc}/u, "Spacing mark"],
  [/\p{Me}/u, "Enclosing mark"],
  [/\p{Nd}/u, "Digit"],
  [/\p{Nl}/u, "Letter number"],
  [/\p{No}/u, "Number"],
  [/\p{Pc}/u, "Connector punctuation"],
  [/\p{Pd}/u, "Dash"],
  [/\p{Ps}/u, "Opening bracket"],
  [/\p{Pe}/u, "Closing bracket"],
  [/\p{Pi}/u, "Opening quote"],
  [/\p{Pf}/u, "Closing quote"],
  [/\p{Po}/u, "Punctuation"],
  [/\p{Sm}/u, "Math symbol"],
  [/\p{Sc}/u, "Currency symbol"],
  [/\p{Sk}/u, "Modifier symbol"],
  [/\p{So}/u, "Symbol"],
  [/\p{Zs}/u, "Space"],
  [/\p{Zl}/u, "Line separator"],
  [/\p{Zp}/u, "Paragraph separator"],
  [/\p{Cc}/u, "Control character"],
  [/\p{Cf}/u, "Invisible format character"],
  [/\p{Co}/u, "Private use"],
  [/\p{Cn}/u, "Unassigned"],
];
const SHOW: Record<number, string> = {
  9: "TAB",
  10: "LF",
  13: "CR",
  32: "SPACE",
  160: "NBSP",
  0x200b: "ZWSP",
  0x200d: "ZWJ",
  0xfeff: "BOM",
};
const LIMIT = 500;

export function inspect(ch: string) {
  const n = ch.codePointAt(0)!;
  const cat = CATS.find(([re]) => re.test(ch))?.[1] ?? "Surrogate";
  const units = Array.from({ length: ch.length }, (_, i) =>
    ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0"),
  );
  const glyph = SHOW[n] ?? (/\p{C}|\p{Z}|\p{M}/u.test(ch) ? "◌" + (/\p{M}/u.test(ch) ? ch : "") : ch);
  return `${glyph}  U+${n.toString(16).toUpperCase().padStart(4, "0")}  ${cat}  UTF-8 ${hexEncode(utf8(ch), " ", true)}  UTF-16 ${units.join(" ")}  &#${n};`;
}

const def: ToolDef<string, string> = {
  id: "unicode-character-inspector",
  name: "Unicode Character Inspector",
  category: "Developer",
  template: "text",
  keywords: ["unicode", "character", "code point", "utf-8", "utf-16", "invisible", "zero width", "what character"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Each character's code point, kind, UTF-8 and UTF-16 bytes. Finds invisible ones.",
  async run(text) {
    const chars = Array.from(text);
    const lines = chars.slice(0, LIMIT).map(inspect);
    if (chars.length > LIMIT)
      lines.push(`… and ${(chars.length - LIMIT).toLocaleString("en-US")} more. The first ${LIMIT} are shown.`);
    return lines.join("\n");
  },
  examples: [
    { name: "a letter", input: "é", expect: "é  U+00E9  Lowercase letter  UTF-8 C3 A9  UTF-16 00E9  &#233;" },
    {
      name: "edge: invisible and astral characters",
      input: "\u200b😀",
      expect: (o) =>
        o.startsWith("ZWSP  U+200B  Invisible format character") &&
        o.includes("U+1F600  Symbol  UTF-8 F0 9F 98 80  UTF-16 D83D DE00"),
    },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
