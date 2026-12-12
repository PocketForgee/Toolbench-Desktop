import { ToolError, type ToolDef } from "../../core/types";
import { loadWords } from "../_lib/dict";
import { int } from "../_lib/random";

type Opt = { mode: "all" | "exact"; min: number };

const counts = (w: string) => {
  const c = new Array<number>(27).fill(0);
  for (const ch of w) c[ch === "?" ? 26 : ch.charCodeAt(0) - 97]!++;
  return c;
};

/** Can `word` be made from the letter counts `have` (index 26 = blanks)? */
function fits(word: string, have: number[]) {
  const c = have.slice();
  for (const ch of word) {
    const i = ch.charCodeAt(0) - 97;
    if (i < 0 || i > 25) return false;
    if (c[i]! > 0) c[i]!--;
    else if (c[26]! > 0) c[26]!--;
    else return false;
  }
  return true;
}

const def: ToolDef<string, string, Opt> = {
  id: "anagram-solver-and-word-unscrambler",
  name: "Anagram Solver & Word Unscrambler",
  category: "Text & writing",
  template: "text",
  keywords: ["anagram solver", "unscramble words", "word finder", "scrabble helper", "jumble solver", "wordle helper"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Type scrambled letters to find every English word they make, longest first, or only full anagrams that use every letter. A ? stands for any letter, like a blank tile.",
  options: {
    defaults: { mode: "all", min: 3 },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["all", "All words"],
          ["exact", "Full anagrams"],
        ],
      },
      { key: "min", label: "Shortest word", type: "slider", min: 2, max: 8 },
    ],
  },
  async run(text, o) {
    const letters = text.toLocaleLowerCase().replace(/[^a-z?]/g, "");
    if (!letters) return "";
    if (letters.length > 20) throw new ToolError("Use up to 20 letters.");
    const have = counts(letters);
    const min = int(o.min, 2, 8, 3);
    const { list } = await loadWords();
    const found = new Set<string>();
    for (const raw of list) {
      const w = raw.toLocaleLowerCase();
      if (
        w.length < min ||
        w.length > letters.length ||
        (o.mode === "exact" && w.length !== letters.length) ||
        /[^a-z]/.test(w)
      )
        continue;
      if (fits(w, have)) found.add(w);
    }
    if (!found.size) return `No ${o.mode === "exact" ? "full anagrams" : "words"} found in "${letters}".`;
    const by = new Map<number, string[]>();
    for (const w of found) by.set(w.length, [...(by.get(w.length) ?? []), w]);
    return [...by]
      .sort((a, b) => b[0] - a[0])
      .map(([n, ws]) => `${n} letters (${ws.length}): ${ws.sort().join(", ")}`)
      .join("\n");
  },
  examples: [
    {
      name: "full anagrams of listen",
      input: "listen",
      opts: { mode: "exact" },
      expect: (s) => /^6 letters \(\d+\): .*\benlist\b.*\bsilent\b/.test(s) && s.includes("tinsel"),
    },
    {
      name: "edge: all words, longest first",
      input: "tac",
      expect: (s) => s.startsWith("3 letters") && /\bact\b/.test(s) && /\bcat\b/.test(s),
    },
    {
      name: "edge: blank tile",
      input: "c?t",
      opts: { mode: "exact" },
      expect: (s) => /\bcat\b/.test(s) && /\bcut\b/.test(s),
    },
    { name: "edge: nothing", input: "qqq", expect: 'No words found in "qqq".' },
    { name: "invalid: too long", input: "abcdefghijklmnopqrstuvwxyz", error: "up to 20" },
  ],
};
export default def;
