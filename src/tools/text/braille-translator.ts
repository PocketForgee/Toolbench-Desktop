import { ToolError, type ToolDef } from "../../core/types";

type Opt = { to: "auto" | "braille" | "text" };

// Unified English Braille, grade 1 (letter by letter). Dots 1–6 are bits 0–5 of U+2800.
const cell = (...dots: number[]) => String.fromCharCode(0x2800 + dots.reduce((b, d) => b | (1 << (d - 1)), 0));
const AJ = [[1], [1, 2], [1, 4], [1, 4, 5], [1, 5], [1, 2, 4], [1, 2, 4, 5], [1, 2, 5], [2, 4], [2, 4, 5]];
const LETTERS: string[] = [
  ...AJ.map((d) => cell(...d)),
  ...AJ.map((d) => cell(...d, 3)),
  ...[
    [1, 3, 6],
    [1, 2, 3, 6],
    [2, 4, 5, 6],
    [1, 3, 4, 6],
    [1, 3, 4, 5, 6],
    [1, 3, 5, 6],
  ].map((d) => cell(...d)),
];
const CAP = cell(6),
  NUM = cell(3, 4, 5, 6),
  LETTER = cell(5, 6);
const PUNCT: Record<string, string> = {
  ",": cell(2),
  ";": cell(2, 3),
  ":": cell(2, 5),
  ".": cell(2, 5, 6),
  "!": cell(2, 3, 5),
  "?": cell(2, 3, 6),
  "'": cell(3),
  "-": cell(3, 6),
  "(": cell(5) + cell(1, 2, 6),
  ")": cell(5) + cell(3, 4, 5),
  "/": cell(4, 5, 6) + cell(3, 4),
  '"': cell(6) + cell(2, 3, 5, 6),
};
const FROM_PUNCT = new Map(Object.entries(PUNCT).map(([k, v]) => [v, k]));

function toBraille(text: string) {
  let out = "",
    inNum = false;
  for (const ch of text) {
    const lower = ch.toLowerCase();
    if (/\d/.test(ch)) {
      if (!inNum) out += NUM;
      inNum = true;
      out += LETTERS[(Number(ch) + 9) % 10];
      continue;
    }
    if (ch === "." && inNum) {
      out += PUNCT["."];
      continue;
    }
    const wasNum = inNum;
    inNum = false;
    if (/^[a-z]$/.test(lower)) {
      // After a number, a–j would read as digits: the letter sign says "this is a letter".
      if (wasNum && lower <= "j" && ch === lower) out += LETTER;
      out += (ch !== lower ? CAP : "") + LETTERS[lower.charCodeAt(0) - 97];
    } else if (PUNCT[ch]) out += PUNCT[ch];
    else if (ch === " " || ch === "\n") out += ch === " " ? "\u2800" : "\n";
    else out += ch;
  }
  return out;
}

function fromBraille(text: string) {
  let out = "",
    cap = false,
    num = false;
  const cells = [...text];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]!;
    const two = c + (cells[i + 1] ?? "");
    if (c === "\u2800" || c === " " || c === "\n") {
      out += c === "\n" ? "\n" : " ";
      num = false;
    } else if (FROM_PUNCT.has(two)) {
      out += FROM_PUNCT.get(two);
      i++;
      num = false;
    } else if (c === CAP) {
      // Any sign that isn't a digit or a decimal point ends number mode (UEB §6.5).
      cap = true;
      num = false;
    } else if (c === NUM) num = true;
    else if (c === LETTER) num = false;
    else if (num && LETTERS.indexOf(c) >= 0 && LETTERS.indexOf(c) < 10) out += String((LETTERS.indexOf(c) + 1) % 10);
    else if (LETTERS.includes(c)) {
      const l = String.fromCharCode(97 + LETTERS.indexOf(c));
      out += cap ? l.toUpperCase() : l;
      cap = false;
      num = false;
    } else if (FROM_PUNCT.has(c)) {
      if (!(num && c === PUNCT["."])) num = false;
      out += FROM_PUNCT.get(c);
    } else if (c >= "\u2800" && c <= "\u28ff")
      throw new ToolError(`Braille cell ${c} isn't in grade 1 English braille (contracted braille isn't supported).`);
    else out += c;
  }
  return out;
}

const def: ToolDef<string, string, Opt> = {
  id: "braille-translator",
  name: "Braille Translator",
  category: "Text & writing",
  template: "text",
  keywords: ["braille", "braille translator", "text to braille", "braille to text", "ueb", "blind alphabet"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "English text to braille cells and back, letter by letter (Unified English Braille grade 1), with capital and number signs. Good for labels and learning; contracted grade 2 isn't covered.",
  options: {
    defaults: { to: "auto" },
    fields: [
      {
        key: "to",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["braille", "To braille"],
          ["text", "To text"],
        ],
      },
    ],
  },
  async run(text, o) {
    const isBraille = /^[\u2800-\u28ff\s]+$/.test(text.trim());
    const to = o.to === "braille" || o.to === "text" ? o.to : isBraille ? "text" : "braille";
    return to === "text" ? fromBraille(text) : toBraille(text);
  },
  examples: [
    { name: "a name and number", input: "Room 12b", expect: "⠠⠗⠕⠕⠍⠀⠼⠁⠃⠰⠃" },
    { name: "edge: back to text", input: "⠠⠗⠕⠕⠍⠀⠼⠁⠃⠰⠃", expect: "Room 12b" },
    { name: "edge: punctuation", input: "yes, no?", expect: "⠽⠑⠎⠂⠀⠝⠕⠦" },
    { name: "edge: a capital after a number", input: "⠼⠑⠠⠁", expect: "5A" },
  ],
};
export default def;
