// XML well-formedness, XML pretty-printing and a conservative HTML minifier. Own code, so the tools stay a
// few kilobytes and run the same in a Worker (no DOMParser there).
import { ToolError } from "../../core/types";
import { htmlDecode } from "./codec";
import { cssMinify } from "./minify";

export function lineCol(src: string, at: number) {
  let line = 1,
    last = -1;
  for (let i = src.indexOf("\n"); i >= 0 && i < at; i = src.indexOf("\n", i + 1)) {
    line++;
    last = i;
  }
  return { line, col: at - last };
}
const fail = (src: string, at: number, msg: string): never => {
  const { line, col } = lineCol(src, at);
  throw new ToolError(`Line ${line}, column ${col}: ${msg}`);
};

// ---------- XML ----------
export type Leaf = { t: "decl" | "pi" | "comment" | "cdata" | "doctype" | "text"; raw: string; at: number };
export type Open = { t: "open"; name: string; attrs: string[]; self: boolean; at: number; end: number };
type Close = { t: "close"; name: string; at: number; end: number };
type Tok = Leaf | Open | Close;

const NAME = /[A-Za-z_:À-￿][\w.:·À-￿-]*/y;
const XML_ENTITIES = new Set(["amp", "lt", "gt", "quot", "apos"]);

function checkRefs(src: string, from: number, text: string, dtd: boolean) {
  const re = /&(?:#[0-9]+;|#x[0-9a-fA-F]+;|([A-Za-z_][\w.-]*);)?/g;
  for (let m; (m = re.exec(text));) {
    if (m[0] === "&") fail(src, from + m.index, "A bare & must be written &amp;.");
    if (m[1] && !dtd && !XML_ENTITIES.has(m[1]))
      fail(src, from + m.index, `&${m[1]}; isn't defined in XML. Only &amp; &lt; &gt; &quot; &apos; are, or use &#…;.`);
  }
}

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  const dtd = /<!DOCTYPE[^>]*\[/.test(src);
  let i = 0;
  const n = src.length;
  const ws = () => {
    while (i < n && /\s/.test(src[i]!)) i++;
  };
  const name = () => {
    NAME.lastIndex = i;
    const m = NAME.exec(src);
    if (!m) return null;
    i += m[0].length;
    return m[0];
  };
  while (i < n) {
    const at = i;
    if (src[i] !== "<") {
      const j = src.indexOf("<", i);
      const end = j < 0 ? n : j;
      const raw = src.slice(i, end);
      checkRefs(src, i, raw, dtd);
      if (raw.includes("]]>")) fail(src, i + raw.indexOf("]]>"), "]]> isn't allowed in text.");
      toks.push({ t: "text", raw, at });
      i = end;
    } else if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4);
      if (end < 0) fail(src, at, "This comment is never closed with -->.");
      const dash = src.slice(i + 4, end).indexOf("--");
      if (dash >= 0) fail(src, i + 4 + dash, "-- isn't allowed inside a comment.");
      toks.push({ t: "comment", raw: src.slice(i, end + 3), at });
      i = end + 3;
    } else if (src.startsWith("<![CDATA[", i)) {
      const end = src.indexOf("]]>", i);
      if (end < 0) fail(src, at, "This CDATA section is never closed with ]]>.");
      toks.push({ t: "cdata", raw: src.slice(i, end + 3), at });
      i = end + 3;
    } else if (src.startsWith("<!DOCTYPE", i)) {
      let depth = 0,
        q = "";
      let j = i + 9;
      for (; j < n; j++) {
        const c = src[j]!;
        if (q) q = c === q ? "" : q;
        else if (c === '"' || c === "'") q = c;
        else if (c === "[") depth++;
        else if (c === "]") depth--;
        else if (c === ">" && depth <= 0) break;
      }
      if (j >= n) fail(src, at, "The DOCTYPE is never closed with >.");
      toks.push({ t: "doctype", raw: src.slice(i, j + 1), at });
      i = j + 1;
    } else if (src.startsWith("<?", i)) {
      const end = src.indexOf("?>", i + 2);
      if (end < 0) fail(src, at, "This <? instruction is never closed with ?>.");
      const raw = src.slice(i, end + 2);
      const target = /^<\?([^\s?]*)/.exec(raw)![1]!;
      if (target.toLowerCase() === "xml") {
        if (at !== 0 && src.slice(0, at).replace(/^\uFEFF/, "") !== "")
          fail(src, at, "The <?xml ?> declaration must be the very first thing in the file.");
        toks.push({ t: "decl", raw, at });
      } else {
        if (!target) fail(src, at + 2, "A <? instruction needs a name.");
        toks.push({ t: "pi", raw, at });
      }
      i = end + 2;
    } else if (src[i + 1] === "/") {
      i += 2;
      const nm = name();
      if (!nm) fail(src, i, "An end tag needs a name, like </item>.");
      ws();
      if (src[i] !== ">") fail(src, i, `The end tag </${nm}> needs a >.`);
      i++;
      toks.push({ t: "close", name: nm!, at, end: i });
    } else {
      i++;
      const nm = name();
      if (!nm) fail(src, at, "A < must start a tag. Write &lt; for a literal <.");
      const attrs: string[] = [];
      const seen = new Set<string>();
      let self = false;
      for (;;) {
        const before = i;
        ws();
        if (src.startsWith("/>", i)) {
          self = true;
          i += 2;
          break;
        }
        if (src[i] === ">") {
          i++;
          break;
        }
        if (i >= n) fail(src, at, `The tag <${nm}> is never closed with >.`);
        if (i === before) fail(src, i, "Attributes must be separated by a space.");
        const an = name();
        if (!an) fail(src, i, `Unexpected “${src[i]}” in the tag <${nm}>.`);
        if (seen.has(an!)) fail(src, i - an!.length, `The attribute ${an} appears twice.`);
        seen.add(an!);
        ws();
        if (src[i] !== "=") fail(src, i, `The attribute ${an} needs a value, like ${an}="…".`);
        i++;
        ws();
        const q = src[i];
        if (q !== '"' && q !== "'") fail(src, i, `The value of ${an} must be in quotes.`);
        const end = src.indexOf(q!, i + 1);
        if (end < 0) fail(src, i, `The value of ${an} is never closed with ${q}.`);
        const val = src.slice(i + 1, end);
        if (val.includes("<"))
          fail(src, i + 1 + val.indexOf("<"), "< isn't allowed inside an attribute value; write &lt;.");
        checkRefs(src, i + 1, val, dtd);
        attrs.push(`${an}=${q}${val}${q}`);
        i = end + 1;
      }
      toks.push({ t: "open", name: nm!, attrs, self, at, end: i });
    }
  }
  return toks;
}

export type El = { open: Open; kids: Node[]; close?: Close };
export type Node = El | Leaf;
export const isEl = (x: Node): x is El => "open" in x;

/** An element's attributes as [name, decoded value]. */
export const attrsOf = (o: Open): [string, string][] =>
  o.attrs.map((a) => {
    const eq = a.indexOf("=");
    return [a.slice(0, eq), htmlDecode(a.slice(eq + 2, -1))];
  });
/** Text of a text or CDATA node, decoded. */
export const textOf = (l: Leaf) => (l.t === "cdata" ? l.raw.slice(9, -3) : l.t === "text" ? htmlDecode(l.raw) : "");

export interface XmlInfo {
  root: string;
  elements: number;
  attributes: number;
  depth: number;
  comments: number;
}

/** Parses and checks well-formedness; throws a ToolError with the line and column of the first problem. */
export function parseXml(src: string): { nodes: Node[]; info: XmlInfo } {
  if (!src.trim()) throw new ToolError("There's no XML here.");
  const top: Node[] = [];
  const stack: El[] = [];
  const info: XmlInfo = { root: "", elements: 0, attributes: 0, depth: 0, comments: 0 };
  let roots = 0;
  for (const t of tokenize(src)) {
    const into = stack.at(-1)?.kids ?? top;
    if (t.t === "open") {
      if (!stack.length && roots++) fail(src, t.at, `A document has one root element; <${t.name}> is a second one.`);
      if (!stack.length) info.root = t.name;
      info.elements++;
      info.attributes += t.attrs.length;
      const el: El = { open: t, kids: [] };
      into.push(el);
      if (!t.self) stack.push(el);
      info.depth = Math.max(info.depth, stack.length + (t.self ? 1 : 0));
    } else if (t.t === "close") {
      const el = stack.pop();
      if (!el) fail(src, t.at, `</${t.name}> closes nothing.`);
      if (el!.open.name !== t.name)
        fail(src, t.at, `</${t.name}> doesn't match <${el!.open.name}> from line ${lineCol(src, el!.open.at).line}.`);
      el!.close = t;
    } else {
      if (!stack.length && t.t === "text" && t.raw.trim())
        fail(src, t.at + t.raw.search(/\S/), "Text must be inside the root element.");
      if (!stack.length && t.t === "cdata") fail(src, t.at, "CDATA must be inside the root element.");
      if (t.t === "doctype" && roots) fail(src, t.at, "The DOCTYPE must come before the root element.");
      if (t.t === "comment") info.comments++;
      into.push(t);
    }
  }
  if (stack.length) {
    const el = stack.at(-1)!;
    fail(src, el.open.at, `<${el.open.name}> is never closed.`);
  }
  if (!roots) throw new ToolError("There's no root element, so this isn't an XML document.");
  return { nodes: top, info };
}

const startTag = (o: Open) => `<${[o.name, ...o.attrs].join(" ")}${o.self ? "/>" : ">"}`;

/** Indents elements one per line. Text-only elements stay on one line; mixed content and
 *  xml:space="preserve" are kept exactly as written. Whitespace between elements is replaced. */
export function formatXml(src: string, unit: string): string {
  const { nodes } = parseXml(src);
  const lines: string[] = [];
  const emit = (n: Node, depth: number) => {
    const pad = unit.repeat(depth);
    if (!isEl(n)) {
      if (n.t !== "text" || n.raw.trim()) lines.push(pad + (n.t === "text" ? n.raw.trim() : n.raw));
      return;
    }
    const { open, close } = n;
    if (open.self) return void lines.push(pad + startTag(open));
    const kids = n.kids.filter((k) => isEl(k) || k.t !== "text" || k.raw.trim());
    const mixed = n.kids.some((k) => !isEl(k) && (k.t === "text" || k.t === "cdata") && k.raw.trim());
    if (/\sxml:space=["']preserve["']/.test(startTag(open)) || (mixed && kids.some(isEl)))
      return void lines.push(pad + startTag(open) + src.slice(open.end, close!.at) + `</${open.name}>`);
    if (!kids.some((k) => isEl(k) || (k.t !== "text" && k.t !== "cdata")))
      return void lines.push(pad + startTag(open) + n.kids.map((k) => (k as Leaf).raw).join("") + `</${open.name}>`);
    lines.push(pad + startTag(open));
    for (const k of kids) emit(k, depth + 1);
    lines.push(pad + `</${open.name}>`);
  };
  for (const n of nodes) emit(n, 0);
  return lines.join("\n");
}

// ---------- HTML ----------
const BLOCK = new Set(
  (
    "html head body title meta link script style base noscript template div p ul ol li dl dt dd table thead tbody " +
    "tfoot tr td th caption colgroup col section article aside header footer nav main h1 h2 h3 h4 h5 h6 form " +
    "fieldset legend figure figcaption blockquote hr address details summary dialog menu option optgroup pre textarea"
  ).split(" "),
);
const RAW = new Set(["script", "style", "pre", "textarea"]);

export type HTok = { k: "tag" | "text" | "comment" | "other" | "raw"; v: string; name?: string; close?: boolean };

const TAG = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;

export function htmlTokens(s: string): HTok[] {
  const out: HTok[] = [];
  let i = 0;
  while (i < s.length) {
    if (s.startsWith("<!--", i)) {
      const end = s.indexOf("-->", i + 4);
      const j = end < 0 ? s.length : end + 3;
      out.push({ k: "comment", v: s.slice(i, j) });
      i = j;
      continue;
    }
    TAG.lastIndex = i;
    const tag = TAG.exec(s);
    if (tag) {
      const name = tag[2]!.toLowerCase();
      const attrs = [...tag[3]!.matchAll(/\s*([^\s"'>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g)].map((m) =>
        m[2] === undefined ? m[1]! : `${m[1]}=${m[2]}`,
      );
      out.push({ k: "tag", v: `<${tag[1]}${[tag[2], ...attrs].join(" ")}${tag[4]}>`, name, close: !!tag[1] });
      i += tag[0].length;
      if (!tag[1] && RAW.has(name)) {
        const close = new RegExp(`</${name}`, "gi");
        close.lastIndex = i;
        const j = close.exec(s)?.index ?? s.length;
        out.push({ k: "raw", v: s.slice(i, j), name });
        i = j;
      }
      continue;
    }
    if (s[i] === "<" && /^<[!?]/.test(s.slice(i, i + 2))) {
      const end = s.indexOf(">", i);
      const j = end < 0 ? s.length : end + 1;
      out.push({ k: "other", v: s.slice(i, j) });
      i = j;
      continue;
    }
    const next = s.indexOf("<", i + 1);
    const j = next < 0 ? s.length : next;
    const last = out.at(-1);
    if (last?.k === "text") last.v += s.slice(i, j);
    else out.push({ k: "text", v: s.slice(i, j) });
    i = j;
  }
  return out;
}

const blockish = (t: HTok | undefined) =>
  !t || ((t.k === "tag" || t.k === "raw") && BLOCK.has(t.name!)) || t.k === "other";

/** Drops comments (not conditional ones) and whitespace browsers ignore; keeps pre, textarea and scripts as written. */
export function htmlMinify(src: string, keepComments = false): string {
  const toks = htmlTokens(src).filter(
    (t) => t.k !== "comment" || keepComments || /^<!--\[if|^<!--\s*\[endif|^<!--!/.test(t.v),
  );
  return toks
    .map((t, i) => {
      if (t.k === "raw") return t.name === "style" ? cssMinify(t.v) : t.v;
      if (t.k !== "text") return t.v;
      let v = t.v.replace(/[ \t\n\r\f]+/g, " ");
      if (blockish(toks[i - 1])) v = v.replace(/^ /, "");
      if (blockish(toks[i + 1])) v = v.replace(/ $/, "");
      return v;
    })
    .join("");
}

/** Plain text of an HTML page: scripts and styles dropped, entities decoded, blocks on their own lines. */
export function stripTags(src: string, keepLines = true): string {
  let s = src
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .replace(/<(script|style|template|noscript)\b[\s\S]*?(<\/\1\s*>|$)/gi, "")
    .replace(/<!doctype[^>]*>/gi, "");
  s = keepLines
    ? s
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(
          /<\/?(p|div|li|tr|h[1-6]|ul|ol|table|section|article|header|footer|blockquote|pre|hr|title)\b[^>]*>/gi,
          "\n",
        )
    : s.replace(/<br\s*\/?>/gi, " ");
  s = s.replace(/<\/?[A-Za-z][^>]*>/g, keepLines ? "" : " ");
  s = htmlDecode(s).replace(/\u00a0/g, " ");
  return keepLines
    ? s
        .split("\n")
        .map((l) => l.replace(/[ \t\f\r]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : s.replace(/\s+/g, " ").trim();
}
