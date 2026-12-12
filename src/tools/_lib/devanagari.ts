// Devanagari ↔ Latin. ISO 15919 (reversible) or IAST; ":" splits what would otherwise read as one letter (k:h, a:i).

export type Scheme = "iso" | "iast";

const VOWELS: Record<string, string> = {
  अ: "a",
  आ: "ā",
  इ: "i",
  ई: "ī",
  उ: "u",
  ऊ: "ū",
  ए: "e",
  ऐ: "ai",
  ओ: "o",
  औ: "au",
  ऍ: "ê",
  ऑ: "ô",
};
const MATRAS: Record<string, string> = {
  "ा": "ā",
  "ि": "i",
  "ी": "ī",
  "ु": "u",
  "ू": "ū",
  "े": "e",
  "ै": "ai",
  "ो": "o",
  "ौ": "au",
  "ॅ": "ê",
  "ॉ": "ô",
};
// Vocalic letters differ between the schemes.
const VOCALIC: Record<Scheme, [indep: string, matra: string, lat: string][]> = {
  iso: [
    ["ऋ", "ृ", "r̥"],
    ["ॠ", "ॄ", "r̥̄"],
    ["ऌ", "ॢ", "l̥"],
    ["ॡ", "ॣ", "l̥̄"],
  ],
  iast: [
    ["ऋ", "ृ", "ṛ"],
    ["ॠ", "ॄ", "ṝ"],
    ["ऌ", "ॢ", "ḷ"],
    ["ॡ", "ॣ", "ḹ"],
  ],
};
const CONSONANTS: Record<string, string> = {
  क: "k",
  ख: "kh",
  ग: "g",
  घ: "gh",
  ङ: "ṅ",
  च: "c",
  छ: "ch",
  ज: "j",
  झ: "jh",
  ञ: "ñ",
  ट: "ṭ",
  ठ: "ṭh",
  ड: "ḍ",
  ढ: "ḍh",
  ण: "ṇ",
  त: "t",
  थ: "th",
  द: "d",
  ध: "dh",
  न: "n",
  प: "p",
  फ: "ph",
  ब: "b",
  भ: "bh",
  म: "m",
  य: "y",
  र: "r",
  ल: "l",
  व: "v",
  श: "ś",
  ष: "ṣ",
  स: "s",
  ह: "h",
};
const EXTRA: Record<Scheme, Record<string, string>> = {
  iso: { ळ: "ḷ", ड़: "ṛ", ढ़: "ṛh" },
  iast: { ळ: "ḻ", ड़: "ṟ", ढ़: "ṟh" },
};
const NUKTA_LAT: Record<string, string> = { क़: "q", ख़: "k͟h", ग़: "ġ", ज़: "z", फ़: "f", य़: "ẏ" };
const SIGNS: Record<Scheme, Record<string, string>> = {
  iso: { "ं": "ṁ", "ः": "ḥ", "ँ": "m̐", ऽ: "’", "।": "|", "॥": "||" },
  iast: { "ं": "ṃ", "ः": "ḥ", "ँ": "m̐", ऽ: "’", "।": "|", "॥": "||" },
};
const VIRAMA = "्";
const NUKTA = "़";

type Kind = "bare" | "syl" | "vowel" | "sign" | "other";
type Piece = { lat: string; kind: Kind; inherent?: boolean };

function tables(scheme: Scheme) {
  // Nukta letters normalise to letter + ़ (they are excluded from composition), so key them that way.
  const nfc = (o: Record<string, string>) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k.normalize("NFC"), v]));
  const cons: Record<string, string> = nfc({ ...CONSONANTS, ...EXTRA[scheme], ...NUKTA_LAT });
  const vowels: Record<string, string> = { ...VOWELS };
  const matras: Record<string, string> = { ...MATRAS };
  for (const [i, m, l] of VOCALIC[scheme]) {
    vowels[i] = l;
    matras[m] = l;
  }
  const signs = SIGNS[scheme];
  // Latin → Devanagari: every Latin spelling of each kind, plus easy ASCII ones.
  const latCons = new Map(Object.entries(cons).map(([d, l]) => [l, d]));
  const latVowel = new Map(Object.entries(vowels).map(([d, l]) => [l, d]));
  latVowel.set("a", "अ");
  const latMatra = new Map(Object.entries(matras).map(([d, l]) => [l, d]));
  const latSign = new Map(Object.entries(signs).map(([d, l]) => [l, d]));
  for (const [ascii, l] of [
    ["aa", "ā"],
    ["ii", "ī"],
    ["uu", "ū"],
  ] as const) {
    latVowel.set(ascii, latVowel.get(l)!);
    latMatra.set(ascii, latMatra.get(l)!);
  }
  latCons.set("sh", "श");
  latSign.set(scheme === "iso" ? "ṃ" : "ṁ", "ं");
  const keys = [...new Set([...latCons.keys(), ...latVowel.keys(), ...latSign.keys()])].sort(
    (a, b) => b.length - a.length,
  );
  return { cons, vowels, matras, signs, latCons, latVowel, latMatra, latSign, keys };
}
const CACHE: Partial<Record<Scheme, ReturnType<typeof tables>>> = {};
const tab = (s: Scheme) => (CACHE[s] ??= tables(s));

const DIGITS = "०१२३४५६७८९";

export function toLatin(src: string, scheme: Scheme = "iso", hindi = false): string {
  const t = tab(scheme);
  const s = [...src.normalize("NFC")];
  const pieces: Piece[] = [];
  for (let i = 0; i < s.length; i++) {
    let ch = s[i]!;
    if (s[i + 1] === NUKTA && Object.hasOwn(t.cons, ch + NUKTA)) ch += s[++i];
    if (Object.hasOwn(t.cons, ch)) {
      const c = t.cons[ch]!;
      const next = s[i + 1] ?? "";
      if (next === VIRAMA) {
        i++;
        pieces.push({ lat: c, kind: "bare" });
      } else if (Object.hasOwn(t.matras, next)) {
        i++;
        pieces.push({ lat: c + t.matras[next], kind: "syl" });
      } else pieces.push({ lat: c + "a", kind: "syl", inherent: true });
    } else if (Object.hasOwn(t.vowels, ch)) pieces.push({ lat: t.vowels[ch]!, kind: "vowel" });
    else if (Object.hasOwn(t.signs, ch))
      pieces.push({ lat: t.signs[ch]!, kind: ch === "।" || ch === "॥" ? "other" : "sign" });
    else if (ch === "ॐ") pieces.push({ lat: "oṁ", kind: "vowel" });
    else if (DIGITS.includes(ch)) pieces.push({ lat: String(DIGITS.indexOf(ch)), kind: "other" });
    else pieces.push({ lat: ch, kind: "other" });
  }
  if (hindi) {
    // Hindi drops the final inherent a of a word longer than one syllable: कमल kamal, राम rām.
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!;
      const last = p.kind !== "other" && (pieces[i + 1]?.kind ?? "other") === "other";
      if (!last || !p.inherent) continue;
      // Kept after a cluster (कृष्ण kṛṣṇa) and in one-syllable words (न na).
      const before = pieces[i - 1];
      if (before && before.kind !== "other" && before.kind !== "bare") p.lat = p.lat.slice(0, -1);
    }
  }
  let out = "";
  let prev: Piece | undefined;
  for (const p of pieces) {
    if (prev && prev.kind !== "other" && p.kind !== "other" && needsBreak(out, p, prev, t.keys)) out += ":";
    out += p.lat;
    prev = p;
  }
  return out;
}

function needsBreak(out: string, p: Piece, prev: Piece, keys: string[]) {
  if (prev.kind === "bare" && p.kind === "vowel") return true;
  for (const k of keys) {
    if (k.length < 2) break;
    for (let cut = 1; cut < k.length; cut++)
      if (out.endsWith(k.slice(0, cut)) && p.lat.startsWith(k.slice(cut))) return true;
  }
  return false;
}

export function toDevanagari(src: string, scheme: Scheme = "iso", hindi = false): string {
  const t = tab(scheme);
  const s = src.normalize("NFC").toLocaleLowerCase();
  let out = "";
  let pending = false; // a consonant waiting for its vowel
  let wasLetter = false;
  const match = (at: number) => t.keys.find((k) => s.startsWith(k, at));
  const endWord = () => {
    if (pending && !hindi) out += VIRAMA;
    pending = false;
  };
  for (let i = 0; i < s.length;) {
    if (s[i] === ":" && wasLetter && match(i + 1)) {
      if (pending) out += VIRAMA;
      pending = false;
      i++;
      continue;
    }
    const k = match(i);
    if (!k) {
      endWord();
      out += s[i];
      wasLetter = false;
      i++;
      continue;
    }
    i += k.length;
    wasLetter = true;
    if (t.latCons.has(k)) {
      if (pending) out += VIRAMA;
      out += t.latCons.get(k);
      pending = true;
    } else if (t.latVowel.has(k)) {
      if (pending) out += k === "a" ? "" : t.latMatra.get(k);
      else out += t.latVowel.get(k);
      pending = false;
    } else {
      if (pending) out += hindi ? "" : VIRAMA;
      pending = false;
      if (k === "|" || k === "||") wasLetter = false;
      out += t.latSign.get(k);
    }
  }
  endWord();
  return out;
}
