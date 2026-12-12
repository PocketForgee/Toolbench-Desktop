import type { ToolDef } from "../../core/types";
import { sentenceList, wordList } from "../_lib/textstats";

const BE = new Set(
  "am is are was were be been being isn't aren't wasn't weren't get gets got gotten getting".split(" "),
);
// Past participles that don't end in -ed.
const IRREGULAR = new Set(
  (
    "arisen awoken borne beaten become begun bent bound bitten bled blown broken bred brought built burnt burst bought " +
    "cast caught chosen come cost crept cut dealt dug done drawn drunk driven eaten fallen fed felt fought found fled flung " +
    "flown forbidden forgotten forgiven frozen given gone ground grown hung heard hidden hit held hurt kept known laid led " +
    "left lent let lit lost made meant met paid put read ridden rung run said seen sought sold sent set shaken shed shot " +
    "shown shrunk shut sung sunk slain slid spoken spent spun split spread stolen stuck stung struck sworn swept swollen " +
    "taken taught torn told thought thrown thrust understood woken worn woven won wound withdrawn written"
  ).split(" "),
);
// -ly words that are nouns, verbs or adjectives, not adverbs.
const NOT_ADVERB = new Set(
  (
    "family reply supply apply rely ally rally belly jelly bully folly lily fly july italy assembly butterfly monopoly " +
    "anomaly melancholy holy ugly silly friendly lovely lonely elderly costly deadly lively curly chilly smelly only early " +
    "likely daily weekly monthly yearly hourly nightly unlikely ghastly ghostly orderly timely worldly bubbly wobbly cuddly " +
    "scholarly cowardly heavenly manly womanly kindly comply imply multiply sly"
  ).split(" "),
);
const QUALIFIERS = new Set(
  "very really just quite rather somewhat actually basically literally totally simply perhaps maybe pretty fairly".split(
    " ",
  ),
);

const isParticiple = (w: string) => IRREGULAR.has(w) || (/^[a-z]{3,}ed$/.test(w) && w !== "need" && w !== "indeed");

export function findings(sentence: string) {
  const ws = wordList(sentence).map((w) => w.toLocaleLowerCase());
  const passive: string[] = [];
  for (let i = 0; i < ws.length; i++) {
    if (!BE.has(ws[i]!)) continue;
    // Allow "was not", "was quickly", "has been being" between the verb and the participle.
    for (let j = i + 1; j < Math.min(ws.length, i + 4); j++) {
      const w = ws[j]!;
      if (isParticiple(w)) {
        passive.push(ws.slice(i, j + 1).join(" "));
        i = j;
        break;
      }
      if (!(w === "not" || w === "been" || w === "being" || (w.endsWith("ly") && !NOT_ADVERB.has(w)))) break;
    }
  }
  const adverbs = ws.filter((w) => /^[a-z]{3,}ly$/.test(w) && !NOT_ADVERB.has(w));
  const qualifiers = ws.filter((w) => QUALIFIERS.has(w));
  return { passive, adverbs, qualifiers };
}

const def: ToolDef<string, string> = {
  id: "passive-voice-and-adverb-finder",
  name: "Passive Voice & Adverb Finder",
  category: "Text & writing",
  template: "text",
  keywords: ["passive voice checker", "adverb finder", "hemingway", "writing style", "weak words", "clear writing"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Finds passive voice (was written, has been sent), -ly adverbs and qualifiers like very and really, sentence by sentence. English only; an adjective after is (is tired) can show up as passive.",
  async run(text) {
    if (!text.trim()) return "";
    const ss = sentenceList(text);
    let p = 0,
      a = 0,
      q = 0;
    const rows: string[] = [];
    ss.forEach((s, i) => {
      const f = findings(s);
      p += f.passive.length;
      a += f.adverbs.length;
      q += f.qualifiers.length;
      const notes = [
        f.passive.length ? `passive: ${f.passive.join(", ")}` : "",
        f.adverbs.length ? `adverbs: ${f.adverbs.join(", ")}` : "",
        f.qualifiers.length ? `qualifiers: ${f.qualifiers.join(", ")}` : "",
      ].filter(Boolean);
      if (notes.length) rows.push(`${i + 1}. ${s}\n   ${notes.join("\n   ")}`);
    });
    const n = `${ss.length} sentence${ss.length === 1 ? "" : "s"}`;
    if (!rows.length) return `No passive voice, -ly adverbs or qualifiers in ${n}.`;
    return `Passive voice: ${p} · Adverbs: ${a} · Qualifiers: ${q} · in ${n}\n\n${rows.join("\n\n")}`;
  },
  examples: [
    {
      name: "one of each",
      input: "The report was written by the team. She quickly read it. It is very good.",
      expect:
        "Passive voice: 1 · Adverbs: 1 · Qualifiers: 1 · in 3 sentences\n\n1. The report was written by the team.\n   passive: was written\n\n2. She quickly read it.\n   adverbs: quickly\n\n3. It is very good.\n   qualifiers: very",
    },
    {
      name: "edge: perfect tense passive and -ly adjectives",
      input: "He has been fired. She is lovely and friendly.",
      expect: (s) =>
        s.includes("passive: been fired") && !s.includes("lovely") && s.startsWith("Passive voice: 1 · Adverbs: 0"),
    },
    {
      name: "edge: clean text",
      input: "We ship the parcel today.",
      expect: "No passive voice, -ly adverbs or qualifiers in 1 sentence.",
    },
    { name: "edge: empty", input: "   ", expect: "" },
  ],
};
export default def;
