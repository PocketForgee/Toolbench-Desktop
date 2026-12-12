import { ToolError, type ToolDef } from "../../core/types";
import { loadRhymes } from "../_lib/dict";

type Opt = { near: boolean };

const VOWEL = /^(AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW)$/;

const def: ToolDef<string, string, Opt> = {
  id: "rhyme-finder",
  name: "Rhyme Finder",
  category: "Text & writing",
  template: "text",
  keywords: ["rhymes with", "rhyming words", "rhyme dictionary", "song lyrics rhymes", "poem rhymes", "near rhymes"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Words that rhyme with yours, grouped by syllables, from the CMU Pronouncing Dictionary, so rhymes go by sound, not spelling (blue, through, shoe). Near rhymes share the vowel sound.",
  options: { defaults: { near: false }, fields: [{ key: "near", label: "Include near rhymes", type: "toggle" }] },
  async run(text, o) {
    const w = text.trim().toLocaleLowerCase();
    if (!w) return "";
    if (!/^[a-z']+$/.test(w)) throw new ToolError("Type one English word.");
    const m = await loadRhymes();
    let key: string | undefined;
    for (const [k, ws] of m) if (ws.some((x) => x.slice(0, -1) === w)) key = k;
    if (!key) return `No rhymes for "${w}" in the dictionary. It may be rare, or nothing rhymes with it (like orange).`;
    const group = (list: string[]) => {
      const by = new Map<number, string[]>();
      for (const x of list) {
        const word = x.slice(0, -1);
        if (word === w) continue;
        const n = Number(x.slice(-1));
        by.set(n, [...(by.get(n) ?? []), word]);
      }
      return [...by]
        .sort((a, b) => a[0] - b[0])
        .map(([n, ws]) => `${n} syllable${n === 1 ? "" : "s"}: ${ws.join(", ")}`);
    };
    const out = [`Rhymes with ${w}:`, ...group(m.get(key)!)];
    if (o.near === true) {
      // Same stressed vowel, any ending: time / line / mind.
      const vowel = key.split(" ").find((p) => VOWEL.test(p));
      const near = [...m]
        .filter(
          ([k]) =>
            k !== key &&
            k.split(" ").find((p) => VOWEL.test(p)) === vowel &&
            k.split(" ").length === key.split(" ").length,
        )
        .flatMap(([, v]) => v);
      if (near.length) out.push("", "Near rhymes:", ...group(near.slice(0, 400)));
    }
    return out.join("\n");
  },
  examples: [
    {
      name: "blue rhymes by sound",
      input: "blue",
      expect: (s) =>
        s.startsWith("Rhymes with blue:\n1 syllable: ") &&
        /\bthrough\b/.test(s) &&
        /\bshoe\b/.test(s) &&
        !/: blue,/.test(s),
    },
    {
      name: "edge: near rhymes",
      input: "time",
      opts: { near: true },
      expect: (s) => /\brhyme\b/.test(s) && s.includes("Near rhymes:") && /\bline\b/.test(s),
    },
    { name: "edge: no rhyme", input: "orange", expect: (s) => s.startsWith('No rhymes for "orange"') },
    { name: "invalid: a sentence", input: "two words", error: "one English word" },
  ],
};
export default def;
