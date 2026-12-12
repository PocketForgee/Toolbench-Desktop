import type { ToolDef } from "../../core/types";
import { toDevanagari, toLatin, type Scheme } from "../_lib/devanagari";

type Opt = { to: "latin" | "devanagari" | "auto"; scheme: Scheme; hindi: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "devanagari-latin-transliterator",
  name: "Devanagari ↔ Latin Transliterator",
  category: "Text & writing",
  template: "text",
  keywords: [
    "hindi to english letters",
    "transliteration",
    "iast",
    "iso 15919",
    "sanskrit roman",
    "romanize hindi",
    "hinglish",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns Hindi, Marathi, Nepali or Sanskrit script into Latin letters and back, letter for letter, in ISO 15919 or IAST. Hindi style drops the silent final a (राम → rām). Type aa, ii, uu or sh if diacritics are hard to reach.",
  options: {
    defaults: { to: "auto", scheme: "iso", hindi: false },
    fields: [
      {
        key: "to",
        label: "Into",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["latin", "Latin"],
          ["devanagari", "Devanagari"],
        ],
      },
      {
        key: "scheme",
        label: "Scheme",
        type: "segmented",
        choices: [
          ["iso", "ISO 15919"],
          ["iast", "IAST"],
        ],
      },
      { key: "hindi", label: "Hindi style (silent final a)", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const scheme: Scheme = o.scheme === "iast" ? "iast" : "iso";
    const hindi = o.hindi === true;
    const toLat = o.to === "latin" || (o.to !== "devanagari" && /[ऀ-ॿ]/.test(text));
    return toLat ? toLatin(text, scheme, hindi) : toDevanagari(text, scheme, hindi);
  },
  examples: [
    { name: "Sanskrit to ISO 15919", input: "संस्कृतम्", expect: "saṁskr̥tam" },
    {
      name: "edge: IAST and Hindi style",
      input: "कृष्ण राम कमल",
      opts: { scheme: "iast", hindi: true },
      expect: "kṛṣṇa rām kamal",
    },
    {
      name: "edge: back to Devanagari with easy spelling",
      input: "namaste, bhaarat",
      opts: { hindi: true },
      expect: "नमस्ते, भारत",
    },
    { name: "edge: letters that would merge get a colon", input: "कइ अद्ह", expect: "ka:i ad:ha" },
  ],
};
export default def;
