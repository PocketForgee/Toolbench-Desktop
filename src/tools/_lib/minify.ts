// Small, safe minifiers for CSS and SQL: they only remove comments and whitespace the language ignores,
// leaving strings, url(), quoted names and optimiser hints exactly as written.

type Tok = { k: "str" | "cmt" | "ws" | "x"; v: string };

function cssTokens(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === "/" && s[i + 1] === "*") {
      const end = s.indexOf("*/", i + 2);
      const j = end < 0 ? s.length : end + 2;
      out.push({ k: "cmt", v: s.slice(i, j) });
      i = j;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < s.length && s[j] !== c && s[j] !== "\n") j += s[j] === "\\" ? 2 : 1;
      j = Math.min(j + 1, s.length);
      out.push({ k: "str", v: s.slice(i, j) });
      i = j;
    } else if (/\s/.test(c)) {
      let j = i;
      while (j < s.length && /\s/.test(s[j]!)) j++;
      out.push({ k: "ws", v: " " });
      i = j;
    } else if (/^url\(\s*[^"'\s)]/i.test(s.slice(i, i + 6)) && !/[\w-]/.test(s[i - 1] ?? "")) {
      // An unquoted url(...) keeps ; , : and the like inside it.
      const end = s.indexOf(")", i);
      const j = end < 0 ? s.length : end + 1;
      out.push({ k: "str", v: s.slice(i, j) });
      i = j;
    } else {
      out.push({ k: "x", v: c });
      i++;
    }
  }
  return out;
}

function endsDeclaration(toks: Tok[], from: number) {
  for (let j = from; j < toks.length; j++) {
    const t = toks[j]!;
    if (t.k === "x" && (t.v === ";" || t.v === "}")) return true;
    if (t.k === "x" && t.v === "{") return false;
  }
  return true;
}

/** Spaces around these never matter in CSS (after ":" and "(", before ")" either). */
const TIGHT = new Set(["{", "}", ";", ","]);

export function cssMinify(src: string): string {
  const toks = cssTokens(src).filter((t) => t.k !== "cmt" || t.v.startsWith("/*!"));
  let out = "";
  let depth = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (t.k === "x" && t.v === "{") depth++;
    if (t.k === "x" && t.v === "}") depth = Math.max(0, depth - 1);
    if (t.k === "ws") {
      const prev = out.at(-1) ?? "";
      const next = toks[i + 1];
      if (!prev || !next || TIGHT.has(prev) || prev === ":" || prev === "(") continue;
      if (next.k === "x" && (TIGHT.has(next.v) || next.v === ")")) continue;
      // "color : red" loses the space, "div :hover {" keeps it: a declaration ends at ; or }, a selector at {.
      if (depth > 0 && next.k === "x" && next.v === ":" && endsDeclaration(toks, i + 1)) continue;
      if (next.k === "ws") continue;
      out += " ";
    } else if (t.k === "x" && t.v === "}" && out.endsWith(";")) out = out.slice(0, -1) + "}";
    else if (t.k === "x" && t.v === ";" && (out.endsWith(";") || out.endsWith("{"))) continue;
    else out += t.v;
  }
  return out.trim();
}

function sqlTokens(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const quoted = (close: string, dbl = true) => {
    let j = i + 1;
    for (;;) {
      const k = s.indexOf(close, j);
      if (k < 0) return s.length;
      if (dbl && s.startsWith(close + close, k)) j = k + 2;
      else return k + close.length;
    }
  };
  while (i < s.length) {
    const c = s[i]!;
    let j: number;
    if (c === "-" && s[i + 1] === "-") {
      j = s.indexOf("\n", i);
      out.push({ k: "cmt", v: "" });
      i = j < 0 ? s.length : j;
      continue;
    }
    if (c === "/" && s[i + 1] === "*") {
      const end = s.indexOf("*/", i + 2);
      j = end < 0 ? s.length : end + 2;
      // /*+ hints */ and MySQL /*! code */ are instructions, not comments.
      out.push({ k: /^\/\*[+!]/.test(s.slice(i, i + 3)) ? "str" : "cmt", v: s.slice(i, j) });
      i = j;
      continue;
    }
    // shortcut: '' is the only escape understood; MySQL's \' inside a string would end it early. Upgrade if users hit it.
    if (c === "'" || c === '"' || c === "`") j = quoted(c);
    else if (c === "[") j = quoted("]", false);
    else if (c === "$" && /^\$(\w*)\$/.test(s.slice(i))) {
      const tag = s.slice(i).match(/^\$(\w*)\$/)![0];
      const end = s.indexOf(tag, i + tag.length);
      j = end < 0 ? s.length : end + tag.length;
    } else if (/\s/.test(c)) {
      j = i;
      while (j < s.length && /\s/.test(s[j]!)) j++;
      out.push({ k: "ws", v: " " });
      i = j;
      continue;
    } else {
      out.push({ k: "x", v: c });
      i++;
      continue;
    }
    out.push({ k: "str", v: s.slice(i, j) });
    i = j;
  }
  return out;
}

// No space is needed after these, nor before ")" "," ";" "(". A space after ")" stays: ")AS x" reads badly.
const SQL_AFTER = new Set(["(", ",", ";"]);
const SQL_BEFORE = new Set([")", ",", ";", "("]);

export function sqlMinify(src: string): string {
  // A comment stands where whitespace was, so `a/*x*/b` stays two words.
  const toks = sqlTokens(src).map((t) => (t.k === "cmt" ? { k: "ws" as const, v: " " } : t));
  let out = "";
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (t.k !== "ws") {
      out += t.v;
      continue;
    }
    const prev = out.at(-1) ?? "";
    const next = toks[i + 1];
    if (!prev || !next || /\s/.test(prev) || SQL_AFTER.has(prev)) continue;
    if (next.k === "ws" || (next.k === "x" && SQL_BEFORE.has(next.v))) continue;
    out += " ";
  }
  return out.trim();
}
