import { ToolError, type ToolDef } from "../../core/types";

type Opt = { mode: "auto" | "encode" | "decode" };

// ITU-R M.1677-1 (International Morse code), letters, figures and punctuation.
const CODE: Record<string, string> = {
  A: ".-",
  B: "-...",
  C: "-.-.",
  D: "-..",
  E: ".",
  F: "..-.",
  G: "--.",
  H: "....",
  I: "..",
  J: ".---",
  K: "-.-",
  L: ".-..",
  M: "--",
  N: "-.",
  O: "---",
  P: ".--.",
  Q: "--.-",
  R: ".-.",
  S: "...",
  T: "-",
  U: "..-",
  V: "...-",
  W: ".--",
  X: "-..-",
  Y: "-.--",
  Z: "--..",
  "0": "-----",
  "1": ".----",
  "2": "..---",
  "3": "...--",
  "4": "....-",
  "5": ".....",
  "6": "-....",
  "7": "--...",
  "8": "---..",
  "9": "----.",
  ".": ".-.-.-",
  ",": "--..--",
  "?": "..--..",
  "'": ".----.",
  "!": "-.-.--",
  "/": "-..-.",
  "(": "-.--.",
  ")": "-.--.-",
  "&": ".-...",
  ":": "---...",
  ";": "-.-.-.",
  "=": "-...-",
  "+": ".-.-.",
  "-": "-....-",
  _: "..--.-",
  '"': ".-..-.",
  $: "...-..-",
  "@": ".--.-.",
  É: "..-..",
};
const FROM = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k]));

export const looksLikeMorse = (s: string) => /^[\s.\-_·•−–/|]+$/.test(s) && /[.\-_·•−–]/.test(s);

function encode(s: string) {
  const missing = new Set<string>();
  const words = s
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      Array.from(w, (c) => CODE[c] ?? (missing.add(c), ""))
        .filter(Boolean)
        .join(" "),
    );
  if (missing.size)
    throw new ToolError(
      `Morse has no code for ${[...missing]
        .slice(0, 5)
        .map((c) => `“${c}”`)
        .join(", ")}.`,
    );
  return words.join(" / ");
}

function decode(s: string) {
  const norm = s.replace(/[·•]/g, ".").replace(/[_−–]/g, "-").replace(/\|/g, "/");
  return norm
    .trim()
    .split(/\s*\/\s*|\s{3,}/)
    .map((w) =>
      w
        .split(/\s+/)
        .filter(Boolean)
        .map((c) => {
          const ch = FROM[c];
          if (!ch) throw new ToolError(`“${c}” isn't a Morse letter.`);
          return ch;
        })
        .join(""),
    )
    .join(" ");
}

const def: ToolDef<string, string, Opt> = {
  id: "morse-code-translator",
  name: "Morse Code Translator",
  category: "Developer",
  template: "text",
  keywords: ["morse", "dots dashes", "sos", "telegraph", "itu", "cw"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to International Morse code and back. Words are split by /.",
  options: {
    defaults: { mode: "auto" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["encode", "To Morse"],
          ["decode", "From Morse"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const d = o.mode === "decode" || (o.mode !== "encode" && looksLikeMorse(text));
    return d ? decode(text) : encode(text);
  },
  examples: [
    { name: "SOS", input: "SOS help", expect: "... --- ... / .... . .-.. .--." },
    { name: "edge: auto-detects Morse, any dash style", input: "··· −−− ···", expect: "SOS" },
    { name: "edge: three spaces split words", input: ".... ..   .-- --- .-. .-.. -..", expect: "HI WORLD" },
    { name: "invalid: no code for ñ", input: "año", error: "no code for" },
  ],
};
export default def;
