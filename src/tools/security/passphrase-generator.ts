import type { ToolDef } from "../../core/types";
import { count, int, randomIndex } from "../_lib/random";

type Opt = { words: number; sep: string; caps: boolean; number: boolean; count: number };

let list: string[] | undefined;
/** The EFF large wordlist (7,776 words, CC BY 3.0 US, eff.org/dice): 12.9 bits a word. */
export async function wordlist() {
  list ??= (await import("../_lib/eff-large-wordlist.txt?raw")).default.trim().split("\n");
  return list;
}

const def: ToolDef<null, string, Opt> = {
  id: "passphrase-generator",
  name: "Passphrase Generator",
  category: "Security",
  template: "generator",
  keywords: ["passphrase", "diceware", "memorable password", "eff wordlist", "random words", "xkcd"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Memorable passwords made of random words from the EFF list. Six words is about 77 bits: strong enough for a password manager's master password.",
  options: {
    defaults: { words: 6, sep: "-", caps: false, number: false, count: 1 },
    fields: [
      { key: "words", label: "Words", type: "slider", min: 3, max: 12, ends: ["3", "12"] },
      {
        key: "sep",
        label: "Between words",
        type: "segmented",
        choices: [
          ["-", "-"],
          [" ", "Space"],
          [".", "."],
          ["_", "_"],
          ["", "None"],
        ],
      },
      { key: "caps", label: "Capitalise each word", type: "toggle" },
      { key: "number", label: "Add a number", type: "toggle", hint: "For sites that demand one" },
      { key: "count", label: "How many", type: "slider", min: 1, max: 20, ends: ["1", "20"] },
    ],
  },
  async run(_, o) {
    const w = await wordlist();
    const n = int(o.words, 3, 12, 6);
    const sep = typeof o.sep === "string" && o.sep.length <= 3 ? o.sep : "-";
    return Array.from({ length: Math.min(20, count(o.count)) }, () => {
      const words = Array.from({ length: n }, () => {
        const x = w[randomIndex(w.length)]!;
        return o.caps === true ? x[0]!.toUpperCase() + x.slice(1) : x;
      });
      if (o.number === true) {
        const i = randomIndex(n);
        words[i] += String(randomIndex(10));
      }
      return words.join(sep);
    }).join("\n");
  },
  examples: [
    { name: "six words", input: null, expect: (s) => /^[a-z-]+$/.test(s) && s.split("-").length >= 6 },
    {
      name: "edge: capitals, spaces and a number",
      input: null,
      opts: { words: 4, sep: " ", caps: true, number: true },
      expect: (s) => s.split(" ").length === 4 && s.split(" ").every((x) => /^[A-Z]/.test(x)) && /\d/.test(s),
    },
    {
      name: "edge: every word is from the list",
      input: null,
      opts: { words: 12, sep: "." },
      expect: (s) => list !== undefined && list.length === 7776 && s.split(".").every((x) => list!.includes(x)),
    },
  ],
};
export default def;
