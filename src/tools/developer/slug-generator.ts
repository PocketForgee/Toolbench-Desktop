import type { ToolDef } from "../../core/types";
import { int } from "../_lib/random";

type Opt = { sep: "-" | "_" | "."; lower: boolean; max: number; perLine: boolean };

// Letters that don't decompose into a base letter plus accent.
const SPECIAL: Record<string, string> = {
  ß: "ss",
  æ: "ae",
  Æ: "AE",
  ø: "o",
  Ø: "O",
  œ: "oe",
  Œ: "OE",
  đ: "d",
  Đ: "D",
  ł: "l",
  Ł: "L",
  þ: "th",
  Þ: "Th",
  ð: "d",
  ı: "i",
  "&": " and ",
  "@": " at ",
};

export function slugify(s: string, sep = "-", lower = true, max = 0) {
  let out = s
    .replace(/[ßæÆøØœŒđĐłŁþÞðı&@]/g, (c) => SPECIAL[c]!)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, sep)
    .replace(new RegExp(`^\\${sep}+|\\${sep}+$`, "g"), "");
  if (lower) out = out.toLowerCase();
  if (max > 0 && out.length > max) {
    out = out.slice(0, max);
    // Cut at a word end when one is near, so the slug doesn't end mid-word.
    const cut = out.lastIndexOf(sep);
    if (cut > max / 2) out = out.slice(0, cut);
  }
  return out;
}

const def: ToolDef<string, string, Opt> = {
  id: "slug-generator",
  name: "Slug Generator",
  category: "Developer",
  template: "text",
  keywords: ["slug", "url slug", "permalink", "seo url", "kebab", "friendly url"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Titles to URL slugs: accents dropped (é to e, ß to ss), symbols removed, words joined with hyphens.",
  options: {
    defaults: { sep: "-", lower: true, max: 0, perLine: true },
    fields: [
      {
        key: "sep",
        label: "Join with",
        type: "segmented",
        choices: [
          ["-", "-"],
          ["_", "_"],
          [".", "."],
        ],
      },
      { key: "lower", label: "Small letters", type: "toggle" },
      { key: "max", label: "Longest (0 for no limit)", type: "number", min: 0, max: 200, unit: "chars" },
      { key: "perLine", label: "One slug per line", type: "toggle" },
    ],
  },
  async run(text, o) {
    const sep = o.sep === "_" || o.sep === "." ? o.sep : "-";
    const max = int(o.max, 0, 200, 0);
    const lines = o.perLine === false ? [text] : text.split(/\r?\n/);
    return lines.map((l) => slugify(l, sep, o.lower !== false, max)).join("\n");
  },
  examples: [
    { name: "a title", input: "Ten Tips for Better Crème Brûlée!", expect: "ten-tips-for-better-creme-brulee" },
    {
      name: "edge: special letters and symbols",
      input: "Straße & Øresund: Łódź’s story",
      expect: "strasse-and-oresund-lodzs-story",
    },
    {
      name: "edge: max length cuts at a word",
      input: "The quick brown fox jumps over the lazy dog",
      opts: { max: 20, sep: "_" },
      expect: "the_quick_brown_fox",
    },
    {
      name: "edge: several lines, other scripts kept",
      input: "Привет мир\n東京 2026",
      expect: "привет-мир\n東京-2026",
    },
  ],
};
export default def;
