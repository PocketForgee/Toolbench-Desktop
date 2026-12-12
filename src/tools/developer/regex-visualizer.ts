import { ToolError, type ToolDef } from "../../core/types";
import { htmlEncode } from "../_lib/codec";
import { svgSrc } from "../_lib/svg";

type N =
  | { t: "alt"; opts: N[] }
  | { t: "seq"; items: N[] }
  | { t: "group"; kind: string; name?: string; n?: number; body: N }
  | { t: "rep"; min: number; max: number; lazy: boolean; body: N }
  | { t: "lit"; text: string }
  | { t: "set"; label: string; neg: boolean; items: string[] }
  | { t: "esc"; label: string }
  | { t: "anchor"; label: string }
  | { t: "ref"; ref: string };

const ESC: Record<string, string> = {
  d: "digit",
  D: "not a digit",
  w: "word character",
  W: "not a word character",
  s: "whitespace",
  S: "not whitespace",
  n: "new line",
  r: "carriage return",
  t: "tab",
  f: "form feed",
  v: "vertical tab",
  "0": "null character",
};

/** Parses a JavaScript regular expression into a tree. */
export function parseRegex(src: string): N {
  let i = 0;
  let groups = 0;
  const fail = (msg: string): never => {
    throw new ToolError(`${msg} (at character ${i + 1}).`);
  };
  const esc = (inSet: boolean): { node: N; text?: string } => {
    const c = src[i++];
    if (c === undefined) fail("The pattern ends with a lone backslash");
    if (Object.hasOwn(ESC, c!)) return { node: { t: "esc", label: ESC[c!]! }, text: ESC[c!] };
    if (!inSet && (c === "b" || c === "B"))
      return { node: { t: "anchor", label: c === "b" ? "word boundary" : "not a word boundary" } };
    if (c === "x" && /^[0-9a-f]{2}/i.test(src.slice(i))) {
      const ch = String.fromCharCode(parseInt(src.slice(i, i + 2), 16));
      i += 2;
      return { node: { t: "lit", text: ch }, text: JSON.stringify(ch) };
    }
    if (c === "u") {
      const m = /^\{([0-9a-f]+)\}|^([0-9a-f]{4})/i.exec(src.slice(i));
      if (m) {
        i += m[0].length;
        const ch = String.fromCodePoint(parseInt(m[1] ?? m[2]!, 16));
        return { node: { t: "lit", text: ch }, text: JSON.stringify(ch) };
      }
    }
    if ((c === "p" || c === "P") && src[i] === "{") {
      const end = src.indexOf("}", i);
      if (end < 0) fail("\\p{ is never closed");
      const prop = src.slice(i + 1, end);
      i = end + 1;
      const label = `${c === "P" ? "not " : ""}Unicode ${prop}`;
      return { node: { t: "esc", label }, text: label };
    }
    if (!inSet && c === "k" && src[i] === "<") {
      const end = src.indexOf(">", i);
      const name = src.slice(i + 1, end);
      i = end + 1;
      return { node: { t: "ref", ref: `"${name}"` } };
    }
    if (!inSet && /[1-9]/.test(c!)) {
      let n = c!;
      while (/\d/.test(src[i] ?? "")) n += src[i++];
      return { node: { t: "ref", ref: n } };
    }
    return { node: { t: "lit", text: c! }, text: JSON.stringify(c) };
  };
  const set = (): N => {
    const neg = src[i] === "^";
    if (neg) i++;
    const items: string[] = [];
    while (i < src.length && src[i] !== "]") {
      let a: string;
      let aChar: string | undefined;
      if (src[i] === "\\") {
        i++;
        const e = esc(true);
        a = e.text ?? "";
        aChar = e.node.t === "lit" ? e.node.text : undefined;
      } else {
        aChar = src[i++]!;
        a = JSON.stringify(aChar);
      }
      if (src[i] === "-" && src[i + 1] !== "]" && i + 1 < src.length && aChar !== undefined) {
        i++;
        let bChar: string;
        if (src[i] === "\\") {
          i++;
          const e = esc(true);
          if (e.node.t !== "lit") fail("A range can't end with a class like \\d");
          bChar = (e.node as { text: string }).text;
        } else bChar = src[i++]!;
        if (bChar.codePointAt(0)! < aChar.codePointAt(0)!) fail(`The range ${aChar}-${bChar} is backwards`);
        items.push(`${aChar}–${bChar}`);
      } else items.push(a.replace(/^"(.*)"$/, "$1"));
    }
    if (src[i] !== "]") fail("A [ is never closed");
    i++;
    return { t: "set", neg, items, label: `${neg ? "none of" : "one of"}: ${items.join(" ")}` };
  };
  const atom = (): N | null => {
    const c = src[i];
    if (c === undefined || c === "|" || c === ")") return null;
    i++;
    if (c === "(") {
      let kind = "capture",
        name: string | undefined;
      if (src[i] === "?") {
        const m = /^\?(:|=|!|<=|<!|<([A-Za-z_$][\w$]*)>)/.exec(src.slice(i));
        if (!m) fail("Unknown group type after (?");
        i += m![0].length;
        kind = { ":": "noncap", "=": "ahead", "!": "notahead", "<=": "behind", "<!": "notbehind" }[m![1]!] ?? "named";
        name = m![2];
      }
      const n = kind === "capture" || kind === "named" ? ++groups : undefined;
      const body = alt();
      if (src[i] !== ")") fail("A ( is never closed");
      i++;
      return { t: "group", kind, name, n, body };
    }
    if (c === "[") return set();
    if (c === "\\") return esc(false).node;
    if (c === ".") return { t: "esc", label: "any character" };
    if (c === "^") return { t: "anchor", label: "start" };
    if (c === "$") return { t: "anchor", label: "end" };
    if ("*+?".includes(c)) fail(`Nothing to repeat before ${c}`);
    if (c === "{" && /^\d+(,\d*)?\}/.test(src.slice(i))) fail("Nothing to repeat before {");
    return { t: "lit", text: c };
  };
  const quant = (body: N): N => {
    const c = src[i];
    let min: number, max: number;
    if (c === "*") [min, max] = [0, Infinity];
    else if (c === "+") [min, max] = [1, Infinity];
    else if (c === "?") [min, max] = [0, 1];
    else if (c === "{" && /^\{\d+(,\d*)?\}/.test(src.slice(i))) {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i))!;
      min = Number(m[1]);
      max = m[2] === undefined ? min : m[3] === "" ? Infinity : Number(m[3]);
      if (max < min) fail(`{${min},${max}} has its numbers the wrong way round`);
      i += m[0].length - 1;
    } else return body;
    i++;
    const lazy = src[i] === "?";
    if (lazy) i++;
    if (body.t === "anchor") fail("An anchor like ^ or $ can't be repeated");
    return { t: "rep", min, max, lazy, body };
  };
  const seq = (): N => {
    const items: N[] = [];
    for (let a = atom(); a; a = atom()) {
      const q = quant(a);
      const last = items.at(-1);
      // Join plain characters into one word, unless the next one is repeated on its own.
      if (q.t === "lit" && last?.t === "lit") last.text += q.text;
      else items.push(q);
    }
    return items.length === 1 ? items[0]! : { t: "seq", items };
  };
  const alt = (): N => {
    const opts = [seq()];
    while (src[i] === "|") {
      i++;
      opts.push(seq());
    }
    return opts.length === 1 ? opts[0]! : { t: "alt", opts };
  };
  const tree = alt();
  if (i < src.length) fail("There's a ) with no ( before it");
  return tree;
}

const times = (min: number, max: number) =>
  max === Infinity
    ? min === 0
      ? "any number of times"
      : min === 1
        ? "one or more times"
        : `${min} or more times`
    : min === max
      ? `exactly ${min} times`
      : min === 0 && max === 1
        ? "optional"
        : `${min} to ${max} times`;

const GROUP: Record<string, string> = {
  capture: "group",
  noncap: "group (not captured)",
  ahead: "followed by",
  notahead: "not followed by",
  behind: "preceded by",
  notbehind: "not preceded by",
};

export function explain(n: N, depth = 0): string[] {
  const pad = "  ".repeat(depth);
  switch (n.t) {
    case "seq":
      return n.items.flatMap((x) => explain(x, depth));
    case "alt":
      return [
        `${pad}either:`,
        ...n.opts.flatMap((o, k) => [`${pad}  ${k ? "or" : "option 1"}:`, ...explain(o, depth + 2)]),
      ];
    case "group":
      return [
        `${pad}${n.kind === "named" ? `group ${n.n} "${n.name}"` : n.kind === "capture" ? `group ${n.n}` : GROUP[n.kind]}:`,
        ...explain(n.body, depth + 1),
      ];
    case "rep":
      return [`${pad}${times(n.min, n.max)}${n.lazy ? ", as few as possible" : ""}:`, ...explain(n.body, depth + 1)];
    case "lit":
      return [`${pad}"${n.text}"`];
    case "set":
      return [`${pad}${n.label}`];
    case "esc":
      return [`${pad}${n.label}`];
    case "anchor":
      return [
        `${pad}${n.label === "start" ? "start of the text (or line with m)" : n.label === "end" ? "end of the text (or line with m)" : n.label}`,
      ];
    case "ref":
      return [`${pad}the same text as group ${n.ref}`];
  }
}

// ---------- railroad diagram ----------
type Box = { w: number; h: number; y: number; svg: string };
const CW = 7.2;
const txt = (s: string) => htmlEncode(s.length > 40 ? s.slice(0, 39) + "…" : s);

function term(label: string, kind: "lit" | "cls" | "anc" | "ref"): Box {
  const w = Math.max(28, Math.ceil(label.length > 40 ? 40 * CW : label.length * CW) + 16);
  const fill = { lit: "#fef3c7", cls: "#dbeafe", anc: "#2b2838", ref: "#ede9fe" }[kind];
  const ink = kind === "anc" ? "#fff" : "#2b2838";
  return {
    w,
    h: 24,
    y: 12,
    svg: `<rect x="0" y="0" width="${w}" height="24" rx="${kind === "lit" ? 12 : 4}" fill="${fill}" stroke="#2b2838"/><text x="${w / 2}" y="16" text-anchor="middle" fill="${ink}">${txt(label)}</text>`,
  };
}
const g = (x: number, y: number, b: Box) => `<g transform="translate(${x} ${y})">${b.svg}</g>`;
const line = (x1: number, y1: number, x2: number, y2: number) =>
  `<path d="M${x1} ${y1}H${x2}${y2 !== y1 ? `V${y2}` : ""}"/>`;

function draw(n: N): Box {
  switch (n.t) {
    case "lit":
      return term(JSON.stringify(n.text).slice(1, -1), "lit");
    case "set":
      return term(n.label, "cls");
    case "esc":
      return term(n.label, "cls");
    case "anchor":
      return term(n.label, "anc");
    case "ref":
      return term(`same as group ${n.ref}`, "ref");
    case "seq": {
      const parts = n.items.map(draw);
      const y = Math.max(...parts.map((p) => p.y));
      const h = y + Math.max(...parts.map((p) => p.h - p.y));
      let x = 0,
        svg = "";
      parts.forEach((p, k) => {
        if (k) {
          svg += line(x, y, x + 16, y);
          x += 16;
        }
        svg += g(x, y - p.y, p);
        x += p.w;
      });
      return { w: x, h, y, svg };
    }
    case "alt": {
      const parts = n.opts.map(draw);
      const inner = Math.max(...parts.map((p) => p.w));
      const w = inner + 48;
      let top = 0,
        svg = "";
      const y0 = parts[0]!.y;
      for (const p of parts) {
        const py = top + p.y;
        svg += g(24, top, p);
        svg +=
          `<path d="M0 ${y0}C12 ${y0} 12 ${py} 24 ${py}"/>` +
          line(24 + p.w, py, w - 24, py) +
          `<path d="M${w - 24} ${py}C${w - 12} ${py} ${w - 12} ${y0} ${w} ${y0}"/>`;
        top += p.h + 10;
      }
      return { w, h: top - 10, y: y0, svg };
    }
    case "group": {
      const b = draw(n.body);
      const label =
        n.kind === "named" ? `group ${n.n} "${n.name}"` : n.kind === "capture" ? `group ${n.n}` : GROUP[n.kind]!;
      const w = Math.max(b.w + 24, label.length * 6.5 + 16);
      const off = (w - b.w) / 2;
      return {
        w,
        h: b.h + 34,
        y: b.y + 22,
        svg: `<rect x="0" y="6" width="${w}" height="${b.h + 26}" rx="6" fill="none" stroke="#6b6880" stroke-dasharray="4 3"/><text x="8" y="4" font-size="11" fill="#6b6880">${txt(label)}</text>${line(0, b.y + 22, off, b.y + 22)}${g(off, 22, b)}${line(off + b.w, b.y + 22, w, b.y + 22)}`,
      };
    }
    case "rep": {
      const b = draw(n.body);
      const w = b.w + 40;
      const top = n.min === 0 ? 16 : 0;
      const y = b.y + top;
      let svg = g(20, top, b) + line(0, y, 20, y) + line(20 + b.w, y, w, y);
      if (n.min === 0) svg += `<path d="M0 ${y}C10 ${y} 10 4 20 4H${w - 20}C${w - 10} 4 ${w - 10} ${y} ${w} ${y}"/>`;
      const bottom = top + b.h + 12;
      if (n.max > 1)
        svg += `<path d="M${w - 20} ${y}C${w - 10} ${y} ${w - 10} ${bottom} ${w - 20} ${bottom}H20C10 ${bottom} 10 ${y} 20 ${y}"/><text x="${w / 2}" y="${bottom + 13}" text-anchor="middle" font-size="11" fill="#6b6880">${txt(times(Math.max(n.min, 1), n.max).replace("one or more times", "repeat"))}${n.lazy ? ", lazy" : ""}</text>`;
      return { w, h: n.max > 1 ? bottom + 16 : top + b.h, y, svg };
    }
  }
}

export function railroad(n: N): string {
  const b = draw(n);
  const w = b.w + 48,
    h = b.h + 16;
  const y = b.y + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="ui-monospace,Consolas,monospace" font-size="12"><g fill="none" stroke="#2b2838" stroke-width="1.5"><circle cx="8" cy="${y}" r="4" fill="#2b2838"/>${line(12, y, 24, y)}</g><g transform="translate(24 8)" fill="none" stroke="#2b2838" stroke-width="1.5">${b.svg}</g><g fill="none" stroke="#2b2838" stroke-width="1.5">${line(24 + b.w, y, w - 12, y)}<circle cx="${w - 8}" cy="${y}" r="4"/></g></svg>`;
}

/** /pattern/flags or a bare pattern. */
function split(text: string): [string, string] {
  const m = /^\/([\s\S]*)\/([dgimsuyv]*)$/.exec(text.trim());
  return m ? [m[1]!, m[2]!] : [text.replace(/\r?\n$/, ""), ""];
}

const def: ToolDef<string, string> = {
  id: "regex-visualizer",
  name: "Regex Visualizer",
  category: "Developer",
  template: "text",
  keywords: [
    "regex visualizer",
    "regex explained",
    "railroad diagram",
    "explain regular expression",
    "regex diagram",
    "regexper",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Draws a JavaScript regular expression as a railroad diagram and explains it step by step in plain words: groups, choices, repeats, character sets and anchors. Paste /pattern/flags or just the pattern.",
  async run(text) {
    if (!text.trim()) return "";
    const [src, flags] = split(text);
    try {
      new RegExp(src, flags.replace("v", "u"));
    } catch (e) {
      throw new ToolError(
        `This isn't a valid JavaScript regex: ${(e as Error).message.replace(/^Invalid regular expression: /, "")}`,
      );
    }
    const lines = explain(parseRegex(src));
    const f: Record<string, string> = {
      g: "every match",
      i: "ignore case",
      m: "^ and $ match at each line",
      s: ". matches new lines",
      u: "Unicode",
      v: "Unicode sets",
      y: "sticky",
      d: "match indices",
    };
    if (flags) lines.unshift(`Flags: ${[...flags].map((c) => f[c] ?? c).join(", ")}`, "");
    return lines.join("\n");
  },
  preview(_, __, text) {
    const [src] = split(text);
    return [
      {
        src: svgSrc(railroad(parseRegex(src))),
        label: "Railroad diagram",
        style: { backgroundColor: "#fff", padding: "12px", overflowX: "auto", placeItems: "center start" },
      },
    ];
  },
  examples: [
    {
      name: "an email-ish pattern",
      input: "/^(?<user>[\\w.]+)@([a-z]+)\\.com$/i",
      expect:
        'Flags: ignore case\n\nstart of the text (or line with m)\ngroup 1 "user":\n  one or more times:\n    one of: word character .\n"@"\ngroup 2:\n  one or more times:\n    one of: a–z\n".com"\nend of the text (or line with m)',
    },
    {
      name: "edge: choice and counted repeat",
      input: "(cat|dog){2,3}?",
      expect:
        '2 to 3 times, as few as possible:\n  group 1:\n    either:\n      option 1:\n        "cat"\n      or:\n        "dog"',
    },
    {
      name: "edge: lookahead and backreference",
      input: "(a)(?!b)\\1",
      expect: 'group 1:\n  "a"\nnot followed by:\n  "b"\nthe same text as group 1',
    },
    { name: "invalid: unclosed group", input: "(ab", error: "isn't a valid JavaScript regex" },
  ],
};
export default def;
