// Words, syllables and readability formulas shared by the writing tools. English rules.

const wordSeg = new Intl.Segmenter("en", { granularity: "word" });
const sentSeg = new Intl.Segmenter("en", { granularity: "sentence" });

export function wordList(text: string): string[] {
  const out: string[] = [];
  for (const s of wordSeg.segment(text)) if (s.isWordLike) out.push(s.segment);
  return out;
}

// Titles and short forms whose full stop doesn't end a sentence, and single initials (J. R. R. Tolkien).
const ABBR =
  /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|vs|e\.g|i\.e|No|Fig|Inc|Ltd|Co|Gen|Gov|Sen|Rep|Capt|Lt|approx|\p{Lu})\.\s*$/u;

export function sentenceList(text: string): string[] {
  const out: string[] = [];
  for (const { segment } of sentSeg.segment(text)) {
    if (out.length && ABBR.test(out[out.length - 1]!)) out[out.length - 1] += " " + segment.trim();
    else if (/[\p{L}\p{N}]/u.test(segment)) out.push(segment.trim());
  }
  return out.filter((s) => /[\p{L}\p{N}]/u.test(s));
}

// Words the vowel-group rule gets wrong, with their true count.
const EXCEPT: Record<string, number> = {
  the: 1,
  every: 2,
  different: 3,
  business: 2,
  people: 2,
  area: 3,
  idea: 3,
  being: 2,
  poem: 2,
  quiet: 2,
  science: 2,
  create: 2,
  created: 3,
  video: 3,
  radio: 3,
  real: 1,
  really: 2,
  simile: 3,
  recipe: 3,
  apostrophe: 4,
  naive: 2,
};

/** English syllables by vowel groups, with the usual silent-e and -ed/-es fixes. */
export function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return /\d/.test(word) ? 1 : 0;
  const known = EXCEPT[w];
  if (known !== undefined) return known;
  if (w.length <= 3) return 1;
  // Silent endings: make, jumped, makes. Kept: table, wanted, boxes.
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w)) w = w.slice(0, -1);
  else if (/[^aeiouytd]ed$/.test(w)) w = w.slice(0, -2);
  else if (/[^aeiouy]es$/.test(w) && !/(?:[sxz]|ch|sh|[cg])es$/.test(w)) w = w.slice(0, -2);
  const groups = w.replace(/^y/, "").match(/[aeiouy]+/g)?.length ?? 0;
  return Math.max(1, groups);
}

export type Readability = {
  words: number;
  sentences: number;
  syllables: number;
  letters: number;
  complex: number; // three or more syllables
  ease: number; // Flesch reading ease
  grade: number; // Flesch–Kincaid grade
  fog: number; // Gunning fog
  smog: number;
  coleman: number; // Coleman–Liau
  ari: number; // Automated readability index
};

export function readability(text: string): Readability {
  const ws = wordList(text);
  const words = ws.length;
  const sentences = Math.max(1, sentenceList(text).length);
  let syl = 0,
    complex = 0,
    letters = 0;
  for (const w of ws) {
    const s = syllables(w);
    syl += s;
    if (s >= 3) complex++;
    letters += w.replace(/[^\p{L}\p{N}]/gu, "").length;
  }
  const wps = words / sentences,
    spw = words ? syl / words : 0;
  const r = (n: number) => Math.round(n * 10) / 10;
  return {
    words,
    sentences: words ? sentences : 0,
    syllables: syl,
    letters,
    complex,
    ease: r(206.835 - 1.015 * wps - 84.6 * spw),
    grade: r(0.39 * wps + 11.8 * spw - 15.59),
    fog: r(0.4 * (wps + (words ? (100 * complex) / words : 0))),
    smog: r(1.043 * Math.sqrt(complex * (30 / sentences)) + 3.1291),
    coleman: r(0.0588 * (words ? (letters / words) * 100 : 0) - 0.296 * (words ? (sentences / words) * 100 : 0) - 15.8),
    ari: r(4.71 * (words ? letters / words : 0) + 0.5 * wps - 21.43),
  };
}

/** Flesch's own bands for the reading-ease score. */
export function easeLabel(ease: number) {
  return ease >= 90
    ? "Very easy (age 11)"
    : ease >= 80
      ? "Easy"
      : ease >= 70
        ? "Fairly easy"
        : ease >= 60
          ? "Plain English (age 13–15)"
          : ease >= 50
            ? "Fairly hard"
            : ease >= 30
              ? "Hard (university)"
              : "Very hard (graduate)";
}

// Common English words left out of frequency and keyword counts.
export const STOP = new Set(
  (
    "a about above after again against all am an and any are as at be because been before being below between both but by " +
    "can could did do does doing down during each few for from further had has have having he her here hers herself him himself " +
    "his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours " +
    "ourselves out over own same she should so some such than that the their theirs them themselves then there these they this " +
    "those through to too under until up very was we were what when where which while who whom why will with would you your " +
    "yours yourself yourselves s t don also us one"
  ).split(" "),
);

/** Count of each word (lower case), most frequent first; ties alphabetical. */
export function frequencies(ws: string[], skipStop: boolean, minLen = 1) {
  const m = new Map<string, number>();
  for (const raw of ws) {
    const w = raw.toLocaleLowerCase();
    if ([...w].length < minLen || (skipStop && STOP.has(w)) || /^\d+$/.test(w)) continue;
    m.set(w, (m.get(w) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
