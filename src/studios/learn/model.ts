// Pure logic for the learning studios: SM-2 scheduling for flashcards, deck text parsing, typing speed.
export interface Card {
  front: string;
  back: string;
  ease: number;
  /** Days until the next review after the last good answer. */
  interval: number;
  reps: number;
  /** When it is next due, ms since epoch. */
  due: number;
}
export interface Deck {
  id: string;
  name: string;
  cards: Card[];
}
export type Grade = 0 | 3 | 4 | 5;
export const GRADES: [Grade, string][] = [
  [0, "Again"],
  [3, "Hard"],
  [4, "Good"],
  [5, "Easy"],
];

const DAY = 86_400_000;
const AGAIN = 10 * 60_000;

export const fresh = (front: string, back: string, now: number): Card => ({
  front,
  back,
  ease: 2.5,
  interval: 0,
  reps: 0,
  due: now,
});

/** SM-2 (Wozniak 1990): a miss restarts the card in 10 minutes; passes grow 1 day, 6 days, then × ease. */
export function review(c: Card, q: Grade, now: number): Card {
  const ease = Math.max(1.3, c.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (q < 3) return { ...c, ease, reps: 0, interval: 0, due: now + AGAIN };
  const reps = c.reps + 1;
  const interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(c.interval * ease * (q === 5 ? 1.3 : 1));
  return { ...c, ease, reps, interval, due: now + interval * DAY };
}

/** "in 10 min", "in 1 day", "in 6 days": what a grade would do, shown on its button. */
export function nextLabel(c: Card, q: Grade, now: number) {
  const ms = review(c, q, now).due - now;
  if (ms < DAY) return `${Math.round(ms / 60_000)} min`;
  const d = Math.round(ms / DAY);
  return d < 60 ? `${d} day${d === 1 ? "" : "s"}` : `${Math.round(d / 30)} mo`;
}

/** One card per line: front and back split by a tab, " | ", " ; " or " - " (the first one found). */
export function parseCards(text: string): [string, string][] {
  return String(text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      for (const sep of ["\t", " | ", "|", " ; ", " - ", " = "]) {
        const i = l.indexOf(sep);
        if (i > 0) return [l.slice(0, i).trim(), l.slice(i + sep.length).trim()] as [string, string];
      }
      return [l, ""] as [string, string];
    })
    .filter(([f, b]) => f && b);
}

/** Re-reads a deck's text, keeping the review history of cards whose front didn't change. */
export function merge(old: Card[], text: string, now: number): Card[] {
  const byFront = new Map(old.map((c) => [c.front, c]));
  return parseCards(text).map(([f, b]) => {
    const was = byFront.get(f);
    return was ? { ...was, back: b } : fresh(f, b, now);
  });
}
export const deckText = (cards: Card[]) => cards.map((c) => `${c.front} | ${c.back}`).join("\n");

/**
 * Typing speed by the usual convention: a word is 5 characters. Gross WPM counts every character typed; net takes
 * off one word a minute for each uncorrected mistake; accuracy is correct characters over typed ones.
 */
export function typingStats(target: string, typed: string, ms: number) {
  const min = Math.max(ms, 1) / 60_000;
  let correct = 0;
  for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) correct++;
  const errors = typed.length - correct;
  const gross = typed.length / 5 / min;
  return {
    gross: Math.round(gross),
    net: Math.max(0, Math.round(gross - errors / min)),
    accuracy: typed.length ? Math.round((correct / typed.length) * 100) : 100,
    errors,
  };
}

export type Q = { a: number; b: number; retry?: boolean };
/** n questions from the chosen tables, times 1 to upTo, never the same fact twice in a row. */
export function makeQuiz(tables: number[], upTo: number, n: number, rnd = Math.random): Q[] {
  const out: Q[] = [];
  while (out.length < n) {
    const q = { a: tables[Math.floor(rnd() * tables.length)]!, b: 1 + Math.floor(rnd() * upTo) };
    const last = out.at(-1);
    const same =
      last && Math.min(last.a, last.b) === Math.min(q.a, q.b) && Math.max(last.a, last.b) === Math.max(q.a, q.b);
    if (same && tables.length * upTo > 1) continue;
    out.push(rnd() < 0.5 ? q : { a: q.b, b: q.a });
  }
  return out;
}
