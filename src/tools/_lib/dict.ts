// Bundled English data, loaded on first use: SCOWL words (sizes 10-60, US and UK) and CMU rhymes.
let words: Promise<{ list: string[]; set: Set<string> }> | undefined;
let rhymes: Promise<Map<string, string[]>> | undefined;

export function loadWords() {
  return (words ??= import("../../data/words.txt?raw").then(({ default: t }) => {
    const list = t.split("\n");
    return { list, set: new Set(list.map((w) => w.toLocaleLowerCase())) };
  }));
}

/** Rhyme key (sounds from the last stressed vowel, ARPAbet) → words, each ending in its syllable count. */
export function loadRhymes() {
  return (rhymes ??= import("../../data/rhymes.txt?raw").then(({ default: t }) => {
    const m = new Map<string, string[]>();
    for (const line of t.split("\n")) {
      const i = line.indexOf(":");
      m.set(line.slice(0, i), line.slice(i + 1).split(" "));
    }
    return m;
  }));
}

/** Damerau-Levenshtein distance, giving up past `max`. */
export function distance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      best = Math.min(best, v);
    }
    if (best > max) return max + 1;
  }
  return d[a.length]![b.length]!;
}
