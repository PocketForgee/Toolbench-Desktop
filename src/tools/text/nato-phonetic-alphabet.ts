import type { ToolDef } from "../../core/types";

type Opt = { icao: boolean };

const WORDS =
  "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(
    " ",
  );
const DIGITS = "Zero One Two Three Four Five Six Seven Eight Nine".split(" ");
// ICAO radiotelephony forms, said that way so they can't be misheard on a bad line.
const ICAO = "Zero Wun Too Tree Fower Fife Six Seven Ait Niner".split(" ");
const BACK = new Map<string, string>();
WORDS.forEach((w, i) => BACK.set(w.toLowerCase(), String.fromCharCode(65 + i)));
[DIGITS, ICAO].forEach((ws) => ws.forEach((w, i) => BACK.set(w.toLowerCase(), String(i))));
for (const [k, v] of [
  ["alpha", "A"],
  ["juliet", "J"],
  ["xray", "X"],
  ["whisky", "W"],
  ["nine", "9"],
  ["dash", "-"],
  ["dot", "."],
  ["stop", "."],
] as const)
  BACK.set(k, v);
const SAY: Record<string, string> = { ".": "Stop", "-": "Dash", "@": "At", "/": "Slash" };

const def: ToolDef<string, string, Opt> = {
  id: "nato-phonetic-alphabet",
  name: "NATO Phonetic Alphabet",
  category: "Text & writing",
  template: "text",
  keywords: [
    "nato alphabet",
    "phonetic alphabet",
    "spelling alphabet",
    "alfa bravo charlie",
    "spell over phone",
    "icao alphabet",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Spells text out as Alfa Bravo Charlie for reading codes over the phone, with / between words. Paste the words back in to get the letters.",
  options: {
    defaults: { icao: false },
    fields: [{ key: "icao", label: "Radio numbers (Tree, Fower, Fife, Niner)", type: "toggle" }],
  },
  async run(text, o) {
    const tokens = text
      .toLowerCase()
      .split(/[\s/,]+/)
      .filter(Boolean);
    // Words back to letters, when every word is a code word.
    if (tokens.length > 1 && tokens.every((t) => BACK.has(t.replace(/[^a-z-]/g, "")))) {
      return text
        .split(/\s*\/\s*|\n/)
        .map((w) =>
          w
            .toLowerCase()
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((t) => BACK.get(t.replace(/[^a-z-]/g, "")))
            .join(""),
        )
        .join(" ")
        .trim();
    }
    const digits = o.icao === true ? ICAO : DIGITS;
    return text
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) =>
        Array.from(word, (ch) => {
          const up = ch.toUpperCase();
          if (/^[A-Z]$/.test(up)) return WORDS[up.charCodeAt(0) - 65];
          if (/^\d$/.test(ch)) return digits[Number(ch)];
          return SAY[ch] ?? ch;
        }).join(" "),
      )
      .join(" / ");
  },
  examples: [
    { name: "a booking code", input: "QX7 4B", expect: "Quebec X-ray Seven / Four Bravo" },
    { name: "edge: radio numbers", input: "395", opts: { icao: true }, expect: "Tree Niner Fife" },
    { name: "edge: words back to letters", input: "Quebec X-ray Seven / Four Bravo", expect: "QX7 4B" },
  ],
};
export default def;
