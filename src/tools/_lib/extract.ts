// "Extract X" tools: find every match, optionally unique and sorted, one per line.
import type { ToolDef } from "../../core/types";

type Opt = { unique: boolean; sort: boolean };

export const URL_RE = /\b(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>"'`]+/gi;

// Practical address shape (RFC 5322 minus quoted and bracketed forms, which people don't write in prose).
export const EMAIL_RE = /[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu;

// A + or digit, then 7–15 digits in total with spaces, dots, dashes or brackets between (E.164 allows 15).
const PHONE_RE = /(?<![\p{L}\p{N}])(?:\+|\(?\d)[\d\s().-]{5,22}\d(?![\p{L}\p{N}])/gu;

/** Phone numbers with where they start; dates (2026-12-12) and plain years are not phone numbers. */
export function phoneMatches(text: string): { value: string; index: number }[] {
  return Array.from(text.matchAll(PHONE_RE), (m) => {
    const lead = m[0].length - m[0].trimStart().length;
    return { value: m[0].trim(), index: m.index + lead };
  }).filter(({ value: p }) => {
    const d = p.replace(/\D/g, "").length;
    return (
      d >= 7 && d <= 15 && !/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(p) && !/^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/.test(p)
    );
  });
}

/** Trailing punctuation belongs to the sentence, not the URL; a ")" stays only if it closes a "(" inside. */
export function trimUrl(u: string) {
  let s = u.replace(/[.,;:!?'"]+$/, "");
  while (s.endsWith(")") && (s.match(/\(/g)?.length ?? 0) < (s.match(/\)/g)?.length ?? 0))
    s = s.slice(0, -1).replace(/[.,;:!?]+$/, "");
  return s;
}

export function extractTool(t: {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  find: (text: string) => string[];
  /** Key for "unique" (e.g. case-insensitive emails). */
  key?: (s: string) => string;
  examples: ToolDef<string, string, Opt>["examples"];
}): ToolDef<string, string, Opt> {
  return {
    id: t.id,
    name: t.name,
    category: "Text & writing",
    template: "text",
    keywords: t.keywords,
    io: { in: "text", out: "text" },
    platforms: ["windows", "android"],
    about: t.about,
    options: {
      defaults: { unique: true, sort: false },
      fields: [
        { key: "unique", label: "Each one once", type: "toggle" },
        { key: "sort", label: "Sort A–Z", type: "toggle" },
      ],
    },
    async run(text, o) {
      let found = t.find(text);
      if (o.unique !== false) {
        const seen = new Set<string>();
        const key = t.key ?? ((s: string) => s);
        found = found.filter((f) => !seen.has(key(f)) && !!seen.add(key(f)));
      }
      if (o.sort === true) found.sort(new Intl.Collator(undefined, { numeric: true }).compare);
      return found.join("\n");
    },
    examples: t.examples,
  };
}
