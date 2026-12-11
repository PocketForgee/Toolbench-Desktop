// Case conversion shared by the twelve case tools. Identifier cases work line by line.
import type { ToolDef } from "../../core/types";

/** Words of an identifier or phrase: splits on spaces, punctuation, camelCase humps and letter–digit edges. */
export function words(s: string): string[] {
  return (
    s
      .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
      .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2") // XMLHttp → XML Http
      .replace(/(\p{N})(\p{Lu}\p{Ll})/gu, "$1 $2") // MP3Player → MP3 Player
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const join =
  (sep: string, upper = false) =>
  (s: string) =>
    words(s)
      .map((w) => (upper ? w.toUpperCase() : w.toLowerCase()))
      .join(sep);

// Chicago-style small words that stay lower case inside a title.
const SMALL = new Set(
  "a an and as at but by en for if in nor of on or per the to v vs via yet from into onto over with up out off".split(
    " ",
  ),
);

/** Title Case: small words stay lower except first and last; words with inner capitals (iPhone, NASA) keep theirs. */
export function titleCase(s: string) {
  return s.replace(/[^\n]+/g, (line) => {
    const parts = line.split(/(\s+)/);
    const idx = parts.map((p, i) => (/\S/.test(p) ? i : -1)).filter((i) => i >= 0);
    const first = idx[0],
      last = idx[idx.length - 1];
    return parts
      .map((p, i) => {
        if (!/\S/.test(p)) return p;
        if (/\p{Ll}\p{Lu}|^\p{Lu}{2,}$/u.test(p) || /[./@]/.test(p.slice(1, -1))) return p; // iPhone, NASA, example.com
        const lower = p.toLowerCase();
        const bare = lower.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
        if (i !== first && i !== last && SMALL.has(bare) && !/[:—–]\s*$/.test(parts[i - 2] ?? "")) return lower;
        // Hyphenated words: each part capitalised (Well-Known).
        return lower.replace(/(^|[-\s"'(“‘[])(\p{L})/gu, (_, a: string, c: string) => a + c.toUpperCase());
      })
      .join("");
  });
}

/** Sentence case: lower case, then a capital after each sentence end; "I" stays a capital. */
export function sentenceCase(s: string) {
  return s
    .toLowerCase()
    .replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (_, a: string, c: string) => a + c.toUpperCase())
    .replace(/\bi\b(?=[\s'’,.!?]|$)/g, "I");
}

export const CASES = {
  camel: (s: string) =>
    words(s)
      .map((w, i) => (i ? cap(w) : w.toLowerCase()))
      .join(""),
  pascal: (s: string) => words(s).map(cap).join(""),
  snake: join("_"),
  kebab: join("-"),
  constant: join("_", true),
  dot: join("."),
  path: join("/"),
  lower: (s: string) => s.toLowerCase(),
  upper: (s: string) => s.toUpperCase(),
  title: titleCase,
  sentence: sentenceCase,
};
export type Case = keyof typeof CASES;

/** Identifier cases apply per line, so a list of names converts in one go. */
export const convert = (s: string, c: Case) =>
  c === "lower" || c === "upper" || c === "title" || c === "sentence"
    ? CASES[c](s)
    : s.split("\n").map(CASES[c]).join("\n");

export function caseTool(t: {
  id: string;
  name: string;
  to: Case;
  keywords: string[];
  about: string;
  examples: ToolDef<string, string>["examples"];
}): ToolDef<string, string> {
  return {
    id: t.id,
    name: t.name,
    category: "Developer",
    template: "text",
    keywords: t.keywords,
    io: { in: "text", out: "text" },
    platforms: ["windows", "android"],
    about: t.about,
    async run(text) {
      return convert(text, t.to);
    },
    examples: t.examples,
  };
}
