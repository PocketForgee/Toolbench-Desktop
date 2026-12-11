// Splits a shell command line the way bash does for quoting, so pasted cURL and docker commands parse.
// Also accepts Windows cmd copies (^ line breaks and ^" quotes) from browser "Copy as cURL (cmd)".
import { ToolError } from "../../core/types";

const ANSI: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  "\\": "\\",
  "'": "'",
  '"': '"',
  "0": "\0",
  e: "\x1b",
  a: "\x07",
  b: "\b",
  f: "\f",
  v: "\v",
};

export function shellWords(src: string): string[] {
  let s = src.replace(/\\\r?\n/g, " ");
  if (/\^\r?\n/.test(s) || /\^"/.test(s)) s = s.replace(/\^\r?\n/g, " ").replace(/\^(.)/g, "$1");
  const out: string[] = [];
  let cur: string | null = null;
  let i = 0;
  const add = (c: string) => (cur = (cur ?? "") + c);
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      if (cur !== null) out.push(cur);
      cur = null;
      i++;
    } else if (c === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0) throw new ToolError("A ' quote is never closed.");
      add(s.slice(i + 1, end));
      i = end + 1;
    } else if (c === "$" && s[i + 1] === "'") {
      // $'…' with C escapes, as Chrome writes request bodies.
      i += 2;
      let v = "";
      for (;;) {
        if (i >= s.length) throw new ToolError("A $' quote is never closed.");
        const d = s[i]!;
        if (d === "'") break;
        if (d === "\\") {
          const e = s[i + 1] ?? "";
          if (e === "x") {
            v += String.fromCharCode(parseInt(s.slice(i + 2, i + 4), 16));
            i += 4;
          } else if (e === "u") {
            v += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16));
            i += 6;
          } else {
            v += ANSI[e] ?? e;
            i += 2;
          }
        } else {
          v += d;
          i++;
        }
      }
      add(v);
      i++;
    } else if (c === '"') {
      i++;
      let v = "";
      for (;;) {
        if (i >= s.length) throw new ToolError('A " quote is never closed.');
        const d = s[i]!;
        if (d === '"') break;
        if (d === "\\" && /["\\$`]/.test(s[i + 1] ?? "")) {
          v += s[i + 1];
          i += 2;
        } else {
          v += d;
          i++;
        }
      }
      add(v);
      i++;
    } else if (c === "\\") {
      add(s[i + 1] ?? "");
      i += 2;
    } else if (c === "#" && cur === null) {
      const nl = s.indexOf("\n", i);
      i = nl < 0 ? s.length : nl;
    } else {
      add(c);
      i++;
    }
  }
  if (cur !== null) out.push(cur);
  return out;
}

/** Quotes a word for bash only when it needs it. */
export const shQuote = (w: string) => (/^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`);
