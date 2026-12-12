// Ported from prototypes/shared/engine.js score() and SYNONYMS.
import type { CatalogTool } from "./types";

/** The 8 starter pins (engine.js PINNED); they also rank slightly ahead in search. */
export const PINNED = [
  "image-compressor",
  "merge-pdf",
  "images-to-pdf",
  "json-formatter",
  "qr-code-generator",
  "emi-calculator",
  "word-counter",
  "password-generator",
];

/** Words people type that are not in the tool names. */
export const SYNONYMS: Record<string, string> = {
  shrink: "compress",
  smaller: "compress",
  reduce: "compress",
  photo: "image",
  picture: "image",
  pic: "image",
  join: "merge",
  combine: "merge",
  loan: "emi",
  jpeg: "jpg",
};

export function score(tool: Pick<CatalogTool, "id" | "name" | "category" | "keywords">, q: string[]): number {
  const name = tool.name.toLowerCase();
  const words = name.split(/[^a-z0-9]+/).filter(Boolean);
  let total = 0;
  const one = (term: string): number => {
    if (name === term) return 100;
    if (words.some((w) => w === term)) return 60;
    if (words.some((w) => w.startsWith(term) && /^(s|es|ed|er|or|ion|ing|ions|ers)$/.test(w.slice(term.length))))
      return 55; // compress → compressor
    if (words.some((w) => w.startsWith(term))) return 45;
    if (name.includes(term)) return 25;
    if (tool.keywords?.some((k) => k === term || k.split(/[^a-z0-9]+/).includes(term))) return 35;
    if (tool.keywords?.some((k) => k.startsWith(term))) return 20;
    if (tool.category.toLowerCase().startsWith(term)) return 12;
    // subsequence match ("imgcmp" → image compressor)
    let i = 0;
    for (const ch of name) if (ch === term[i]) i++;
    return i === term.length && term.length > 2 ? 6 : 0;
  };
  for (const term of q) {
    // A synonym adds a reading ("loan" also finds EMI); the word as typed still counts.
    const syn = Object.hasOwn(SYNONYMS, term) ? SYNONYMS[term] : undefined;
    const s = Math.max(one(term), syn ? one(syn) : 0);
    if (!s) return 0;
    total += s;
  }
  // shorter names first among equals; starter pins slightly ahead
  return total - name.length * 0.3 + (PINNED.includes(tool.id) ? 10 : 0);
}

export function search<T extends Pick<CatalogTool, "id" | "name" | "category" | "keywords">>(
  pool: T[],
  query: string,
  limit = 50,
): T[] {
  const q = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!q.length) return pool.slice(0, limit);
  return pool
    .map((tool) => ({ tool, s: score(tool, q) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((r) => r.tool);
}
