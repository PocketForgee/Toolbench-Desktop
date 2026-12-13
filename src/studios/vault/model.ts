// Password Vault entries and the pure helpers around them (search, generate, validate an import).
import { randomIndex } from "../../tools/_lib/random";

export type Entry = {
  id: string;
  title: string;
  user: string;
  pass: string;
  url: string;
  note: string;
  updated: number;
};

export const blank = (now: number): Entry => ({
  id: crypto.randomUUID(),
  title: "",
  user: "",
  pass: "",
  url: "",
  note: "",
  updated: now,
});

/** Entries matching every word in title, user name or web address; A–Z. */
export function search(list: Entry[], q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter((e) => words.every((w) => `${e.title} ${e.user} ${e.url}`.toLowerCase().includes(w)))
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}

const SETS = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%^&*-_=+?"];

/** A random password with at least one of each kind of character (look-alikes like l, 1, O, 0 left out). */
export function generate(length = 20) {
  const n = Math.max(8, Math.min(64, Math.round(length)));
  const all = SETS.join("");
  const chars = SETS.map((s) => s[randomIndex(s.length)]!);
  while (chars.length < n) chars.push(all[randomIndex(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

/** Entries read back from the vault: anything malformed is dropped rather than trusted. */
export function parseEntries(json: string): Entry[] {
  const v: unknown = JSON.parse(json);
  if (!Array.isArray(v)) return [];
  const s = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
  return v
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      id: s(x.id, 64) || crypto.randomUUID(),
      title: s(x.title, 200),
      user: s(x.user, 300),
      pass: s(x.pass, 1000),
      url: s(x.url, 1000),
      note: s(x.note, 20000),
      updated: typeof x.updated === "number" ? x.updated : 0,
    }));
}

/** Entries that share a password with another entry, by id. */
export function reused(list: Entry[]) {
  const by = new Map<string, string[]>();
  for (const e of list) if (e.pass) by.set(e.pass, [...(by.get(e.pass) ?? []), e.id]);
  return new Set([...by.values()].filter((ids) => ids.length > 1).flat());
}
