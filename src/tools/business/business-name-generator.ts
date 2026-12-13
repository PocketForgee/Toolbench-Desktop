import { ToolError, type ToolDef } from "../../core/types";
import { randomIndex } from "../_lib/random";

type Opt = { words: string; style: string; count: number };

const SUFFIX = [
  "ly",
  "ify",
  "hub",
  "works",
  "lab",
  "co",
  "nest",
  "craft",
  "studio",
  "box",
  "wise",
  "loop",
  "point",
  "base",
  "kart",
  "mint",
  "spark",
  "field",
  "line",
  "house",
];
const PREFIX = [
  "get",
  "try",
  "go",
  "my",
  "the",
  "true",
  "bright",
  "clear",
  "true",
  "first",
  "next",
  "smart",
  "good",
  "little",
  "open",
];
const NOUNS = [
  "Studio",
  "Works",
  "Collective",
  "Company",
  "Supply",
  "House",
  "Lab",
  "Bureau",
  "Atelier",
  "Trading Co.",
];
const pick = <T>(a: T[]) => a[randomIndex(a.length)]!;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Joins two words where they overlap best, or the start of one with the end of the other. */
export function blend(a: string, b: string) {
  for (let k = Math.min(a.length, b.length) - 1; k >= 2; k--) if (a.endsWith(b.slice(0, k))) return a + b.slice(k);
  const cut = (w: string, from: boolean) =>
    w.length <= 4 ? w : from ? w.slice(0, Math.ceil(w.length * 0.6)) : w.slice(Math.floor(w.length * 0.4));
  return cut(a, true) + cut(b, false);
}

const def: ToolDef<null, string, Opt> = {
  id: "business-name-generator",
  name: "Business Name Generator",
  category: "Business",
  template: "generator",
  keywords: ["business name generator", "brand name ideas", "company name ideas", "startup name", "shop name ideas"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Name ideas from a few words about your business: blends of your words, short brandable endings (-ly, -hub, -craft), friendly starts (get, my, the) and classic forms (… Studio, … & Co.). Tap Again for more. Check the name is free before you use it.",
  options: {
    defaults: { words: "coffee, cozy, corner", style: "mixed", count: 20 },
    fields: [
      { key: "words", label: "Words about your business", type: "text", placeholder: "bakery, fresh, family" },
      {
        key: "style",
        label: "Style",
        type: "segmented",
        choices: [
          ["mixed", "Mixed"],
          ["blend", "Blends"],
          ["brandable", "Brandable"],
          ["classic", "Classic"],
        ],
      },
      { key: "count", label: "How many", type: "number", min: 5, max: 100, step: 1 },
    ],
  },
  async run(_, o) {
    const words = String(o.words ?? "")
      .toLowerCase()
      .split(/[,\s]+/)
      .map((w) => w.replace(/[^a-z]/g, ""))
      .filter((w) => w.length >= 2)
      .slice(0, 10);
    if (!words.length) throw new ToolError("Write a word or two about your business, like bakery, fresh.");
    const n = Math.round(Number(o.count));
    if (!(n >= 5 && n <= 100)) throw new ToolError("Ask for 5 to 100 names.");
    const style = ["blend", "brandable", "classic"].includes(String(o.style)) ? String(o.style) : "mixed";
    const makers: Record<string, () => string> = {
      blend: () => (words.length > 1 ? cap(blend(pick(words), pick(words))) : cap(blend(words[0]!, pick(SUFFIX)))),
      brandable: () => (randomIndex(2) ? cap(pick(words)) + pick(SUFFIX) : cap(pick(PREFIX)) + cap(pick(words))),
      classic: () =>
        randomIndex(3) ? `${cap(pick(words))} ${pick(NOUNS)}` : `${cap(pick(words))} & ${cap(pick(words))}`,
    };
    const kinds = style === "mixed" ? Object.keys(makers) : [style];
    const out = new Set<string>();
    for (let tries = 0; out.size < n && tries < n * 40; tries++) {
      const name = makers[pick(kinds)]!();
      if (!/(.)\1\1/.test(name.toLowerCase()) && !/^(\w+) & \1$/i.test(name)) out.add(name);
    }
    return [...out].join("\n");
  },
  examples: [
    { name: "20 mixed ideas", input: null, expect: (s) => s.split("\n").length >= 15 && /coffee|cozy|corner/i.test(s) },
    {
      name: "classic forms",
      input: null,
      opts: { style: "classic", count: 10 },
      expect: (s) =>
        s
          .split("\n")
          .every((l) => / (Studio|Works|Collective|Company|Supply|House|Lab|Bureau|Atelier|Trading Co\.)$| & /.test(l)),
    },
    {
      name: "edge: one word still blends",
      input: null,
      opts: { words: "bake", style: "blend", count: 5 },
      expect: (s) => s.split("\n").length >= 3 && s.toLowerCase().includes("bak"),
    },
    { name: "invalid: no words", input: null, opts: { words: "  !!" }, error: "word or two" },
  ],
};
export default def;
