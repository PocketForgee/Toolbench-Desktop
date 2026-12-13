// Markdown Editor toolbar actions: wrap the selection, or prefix the selected lines.

export type Sel = { text: string; a: number; b: number };

/** Wraps the selection in `l`/`r` (or inserts `empty` between them when nothing is selected). */
export function wrapSel(s: Sel, l: string, r = l, empty = ""): Sel {
  const inner = s.text.slice(s.a, s.b) || empty;
  const text = s.text.slice(0, s.a) + l + inner + r + s.text.slice(s.b);
  return { text, a: s.a + l.length, b: s.a + l.length + inner.length };
}

/** Prefixes every selected line (a numbered list counts up), or removes the prefix when all lines have it. */
export function prefixLines(s: Sel, prefix: string | ((i: number) => string)): Sel {
  const start = s.text.lastIndexOf("\n", s.a - 1) + 1;
  const endNl = s.text.indexOf("\n", Math.max(s.b - (s.b > s.a && s.text[s.b - 1] === "\n" ? 1 : 0), s.a));
  const end = endNl < 0 ? s.text.length : endNl;
  const lines = s.text.slice(start, end).split("\n");
  const p = (i: number) => (typeof prefix === "string" ? prefix : prefix(i));
  const strip = typeof prefix === "string" ? (l: string) => l.startsWith(prefix) : (l: string) => /^\d+\. /.test(l);
  const all = lines.every((l) => strip(l));
  const out = lines
    .map((l, i) => (all ? l.replace(typeof prefix === "string" ? prefix : /^\d+\. /, "") : p(i) + l))
    .join("\n");
  return { text: s.text.slice(0, start) + out + s.text.slice(end), a: start, b: start + out.length };
}

/** The headings, for an outline: level and text, code blocks skipped. */
export function headings(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, "")
    .split("\n")
    .map((l) => /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ level: m[1]!.length, text: m[2]! }));
}
