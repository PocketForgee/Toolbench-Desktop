import type { ToolDef } from "../../core/types";

type Opt = { fix: boolean };

// The same word twice in a row, across spaces or a line break: "the the", "is\nis". Case doesn't matter.
const DOUBLE = /(?<![\p{L}\p{N}_'’-])([\p{L}\p{M}\p{N}'’]+)(\s+)\1(?![\p{L}\p{N}_'’-])/giu;
// Doubles that are often right: "had had", "that that", "bye bye", "no no".
const FINE = new Set(["had", "that", "bye", "no", "very", "so", "ha", "knock", "is"].map((w) => w));

const def: ToolDef<string, string, Opt> = {
  id: "duplicate-word-finder",
  name: "Duplicate Word Finder",
  category: "Text & writing",
  template: "text",
  keywords: ["duplicate words", "repeated words", "the the", "double words", "proofread", "typo finder"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: 'Finds a word typed twice in a row ("the the"), even across a line break, and can remove the extra one.',
  options: {
    defaults: { fix: false },
    fields: [{ key: "fix", label: "Show the text with the repeats removed", type: "toggle" }],
  },
  async run(text, o) {
    if (o.fix === true) return text.replace(DOUBLE, (m, w: string) => (FINE.has(w.toLowerCase()) ? m : w));
    const found: string[] = [];
    for (const m of text.matchAll(DOUBLE)) {
      if (FINE.has(m[1]!.toLowerCase())) continue;
      const before = text.slice(0, m.index);
      const line = before.split("\n").length,
        col = before.length - before.lastIndexOf("\n");
      const ctxStart = Math.max(0, m.index - 20);
      const snippet =
        (ctxStart ? "…" : "") +
        text
          .slice(ctxStart, m.index + m[0].length + 20)
          .replace(/\s+/g, " ")
          .trim() +
        (m.index + m[0].length + 20 < text.length ? "…" : "");
      found.push(`Line ${line}, col ${col}: “${m[1]} ${m[1]}”  ${snippet}`);
    }
    return found.length ? found.join("\n") : text.trim() ? "No doubled words." : "";
  },
  examples: [
    {
      name: "doubled words",
      input: "It was the the best of times.\nWe went to\nto the sea.",
      expect: (s) =>
        s.split("\n").length === 2 &&
        s.startsWith("Line 1, col 8: “the the”  It was the the best") &&
        s.includes("\nLine 2, col 9: “to to”  …"),
    },
    {
      name: "edge: fix them, keep 'had had'",
      input: "She had had a a long day day.",
      opts: { fix: true },
      expect: "She had had a long day.",
    },
    { name: "edge: parts of words don't count", input: "Their theirs; this this-way", expect: "No doubled words." },
  ],
};
export default def;
