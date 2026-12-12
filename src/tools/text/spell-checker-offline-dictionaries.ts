import type { ToolDef } from "../../core/types";
import { distance, loadWords } from "../_lib/dict";

type Opt = { ignoreCaps: boolean; custom: string };

/** Up to five dictionary words close to `w`, closest and most common-length first. */
export function suggest(w: string, list: string[]): string[] {
  const lw = w.toLocaleLowerCase();
  const max = lw.length <= 4 ? 1 : 2;
  const hits: [string, number, number][] = [];
  // The list runs from the most common words to the rarest, so the index ranks ties.
  list.forEach((cand, rank) => {
    const c = cand.toLocaleLowerCase();
    if (Math.abs(c.length - lw.length) > max || (c[0] !== lw[0] && c[1] !== lw[1])) return;
    const d = distance(lw, c, max);
    // Swapped letters are the commonest typo (teh, recieve): rank them ahead of other one-letter changes.
    const swap = d === 1 && c.length === lw.length && [...c].sort().join("") === [...lw].sort().join("");
    if (d <= max) hits.push([cand, swap ? 0.5 : d, rank]);
  });
  return hits
    .sort((a, b) => a[1] - b[1] || a[2] - b[2])
    .slice(0, 5)
    .map(([c]) => c);
}

const def: ToolDef<string, string, Opt> = {
  id: "spell-checker-offline-dictionaries",
  name: "Spell Checker (offline dictionaries)",
  category: "Text & writing",
  template: "text",
  keywords: [
    "spell check",
    "spelling mistakes",
    "typo finder",
    "check spelling offline",
    "misspelled words",
    "proofread",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Finds misspelled words and suggests fixes from a built-in English dictionary of 79,000 common words (US and UK spellings), all on this device. Rare words and names may be flagged; add them to your own list.",
  options: {
    defaults: { ignoreCaps: true, custom: "" },
    fields: [
      { key: "ignoreCaps", label: "Skip capitalised names and acronyms", type: "toggle" },
      { key: "custom", label: "Your words (one per line or comma)", type: "text", multiline: true },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { list, set } = await loadWords();
    const mine = new Set(
      (typeof o.custom === "string" ? o.custom : "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((w) => w.toLocaleLowerCase()),
    );
    const seen = new Map<string, { n: number; line: number }>();
    text.split(/\r?\n/).forEach((line, li) => {
      for (const m of line.matchAll(/[A-Za-z]+(?:'[A-Za-z]+)*/g)) {
        const w = m[0];
        const lw = w.toLocaleLowerCase();
        if (w.length < 2 || set.has(lw) || mine.has(lw)) continue;
        // Possessives and plurals of known words: dog's, cats.
        if ((lw.endsWith("'s") && set.has(lw.slice(0, -2))) || (lw.endsWith("s'") && set.has(lw.slice(0, -1))))
          continue;
        if (o.ignoreCaps !== false && /^[A-Z]/.test(w) && m.index! > 0 && !/[.!?]\s*$/.test(line.slice(0, m.index)))
          continue;
        if (o.ignoreCaps !== false && /^[A-Z]{2,}$/.test(w)) continue;
        const prev = seen.get(w);
        seen.set(w, { n: (prev?.n ?? 0) + 1, line: prev?.line ?? li + 1 });
      }
    });
    if (!seen.size) return "No spelling mistakes found.";
    const rows = [...seen].map(([w, { n, line }]) => {
      const s = suggest(w, list);
      const fix = s.map((x) => (/^[A-Z]/.test(w) ? x[0]!.toUpperCase() + x.slice(1) : x));
      return `${w}${n > 1 ? ` (${n}×)` : ""}, line ${line}: ${fix.length ? fix.join(", ") : "no suggestion"}`;
    });
    return `${seen.size} word${seen.size === 1 ? "" : "s"} to check:\n${rows.join("\n")}`;
  },
  examples: [
    {
      name: "typos with suggestions",
      input: "I recieve teh letter tomorow.",
      expect: (s) =>
        s.startsWith("3 words to check:\n") &&
        /recieve, line 1: receive/.test(s) &&
        /teh, line 1: the,/.test(s) &&
        /tomorow, line 1: tomorrow/.test(s),
    },
    {
      name: "edge: clean text",
      input: "The quick brown fox jumps over the lazy dog's back.",
      expect: "No spelling mistakes found.",
    },
    {
      name: "edge: names skipped, your words accepted",
      input: "We met Priyanka at Zorbix HQ.",
      opts: { custom: "zorbix" },
      expect: "No spelling mistakes found.",
    },
    { name: "edge: UK spelling is fine", input: "The colour of the harbour.", expect: "No spelling mistakes found." },
  ],
};
export default def;
